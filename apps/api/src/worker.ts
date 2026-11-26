// BullMQ worker: collects each company, persisting every area as it finishes, then analyzes.
// Resumable: on retry or restart, areas already saved as ok/skipped are not collected again.
import "@vesper/db/env";
import { analyze, collectCompany, providerFromEnv, storeFrom, scorecard, type Area, type CompanyInput, type Discovered, type ProviderId, type RunStatus } from "@vesper/core";
import { closeDb } from "@vesper/db";
import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { cancelChannel, closeQueue, publish, QUEUE, redisConnection, type ResearchJob } from "./queue.js";
import * as repo from "./repo.js";

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 2);

class Cancelled extends Error {}

async function processRun(runId: string): Promise<RunStatus> {
  const run = await repo.runForWorker(runId);
  if (!run) return "failed";
  if (run.status === "cancelled" || run.status === "completed" || run.status === "partial") return run.status;

  const abort = new AbortController();
  const sub = new Redis(process.env.REDIS_URL!);
  await sub.subscribe(cancelChannel(runId));
  sub.on("message", () => abort.abort());
  const checkCancelled = async () => {
    if (abort.signal.aborted || (await repo.getRunRow(runId))?.status === "cancelled") {
      abort.abort();
      throw new Cancelled();
    }
  };

  try {
    await repo.setRunStatus(runId, "running", { startedAt: run.startedAt ?? new Date(), error: null });
    await publish(runId, { type: "status", status: "running" });
    const only = repo.SCOPE_AREAS[run.research.scope];

    // Companies run in parallel; each company's areas also run in parallel inside collectCompany.
    await Promise.all(
      run.snapshots.map(async snap => {
        const done = snap.sourceRuns.filter(sr => sr.status === "ok" || sr.status === "skipped").map(sr => sr.area as Area);
        const pending = snap.sourceRuns.filter(sr => !done.includes(sr.area as Area));
        if (pending.length) {
          await collectCompany(snap.company.domain, {
            prefix: snap.prefix,
            done,
            found: (snap.discovered as Discovered | null) ?? undefined,
            startSeq: await repo.maxRefSeq(snap.id),
            only,
            signal: abort.signal,
            onArea: async (area, state, result, found) => {
              await checkCancelled();
              if (state === "running") await repo.markArea(snap.id, area, "running");
              else if (result) await repo.saveArea(snap.id, result, found);
              await publish(runId, { type: "area", companyId: snap.companyId, domain: snap.company.domain, area, label: area, status: state, reason: result?.reason, evidenceCount: result?.evidence.length ?? 0 });
            },
          }).then(async c => {
            // Identity and review content come from the collection that just ran.
            await repo.finishSnapshot(snap.id, { brand: c.brand, identity: c.identity, content: c.content, credits: c.credits });
            await repo.updateCompany(snap.companyId, { name: c.brand, logoUrl: c.identity.logo ?? null });
          });
        }
        // Scorecard from everything persisted for this snapshot (includes areas from earlier attempts).
        const evidence = await repo.snapshotEvidence(snap.id);
        const unknowns = await repo.snapshotUnknowns(snap.id);
        const card = scorecard(storeFrom(snap.prefix, evidence as never, unknowns.map(u => ({ channel: u.channel, reason: u.reason, manualCheck: u.manualCheck ?? undefined }))));
        const home = evidence.find(e => e.source === "website" && e.title.startsWith("Homepage positioning"));
        const description = (home?.data as { metaDescription?: string } | undefined)?.metaDescription;
        if (description) await repo.updateCompany(snap.companyId, { description: description.slice(0, 300) });
        await repo.finishSnapshot(snap.id, { scorecard: card, status: evidence.length ? "ok" : "error" });
      }),
    );
    await checkCancelled();

    // ---- Analysis -------------------------------------------------------------------------
    await repo.setRunStatus(runId, "analyzing");
    await publish(runId, { type: "status", status: "analyzing", message: "Finding insights and opportunities" });
    const fresh = (await repo.runForWorker(runId))!;
    const inputs: CompanyInput[] = [];
    const companyIds = new Map<string, string>();
    for (const snap of fresh.snapshots) {
      companyIds.set(snap.company.domain, snap.companyId);
      const unknowns = await repo.snapshotUnknowns(snap.id);
      inputs.push({
        domain: snap.company.domain,
        brand: snap.brand ?? snap.company.name,
        role: snap.role,
        evidence: await repo.snapshotEvidence(snap.id),
        unknowns: unknowns.map(u => ({ channel: u.channel, reason: u.reason, manualCheck: u.manualCheck, area: u.area })),
        scorecard: (snap.scorecard as CompanyInput["scorecard"]) ?? [],
        areas: snap.sourceRuns.map(sr => ({ area: sr.area, state: sr.status, reason: sr.reason })),
        previous: await repo.previousSnapshot(snap.companyId, snap.createdAt, runId),
      });
    }

    const target = inputs.find(i => i.role === "target");
    if (!target?.evidence.length) {
      const reason = fresh.snapshots.find(sn => sn.role === "target")?.sourceRuns.find(sr => sr.area === "website")?.reason ?? "No data could be retrieved for the target company";
      await repo.setRunStatus(runId, "failed", { error: reason, finishedAt: new Date() });
      return "failed";
    }

    let provider = null;
    try {
      provider = providerFromEnv(run.aiProvider as ProviderId, run.aiModel ?? undefined);
    } catch (err) {
      await publish(runId, { type: "message", message: `AI provider unavailable, using rule-based analysis: ${(err as Error).message}` });
    }
    const analysis = await analyze(inputs, { provider, signal: abort.signal, onStatus: message => void publish(runId, { type: "message", message }) });
    // Partial: usable, but some areas couldn't be retrieved (spec §7: never show the whole research as failed).
    const anyError = fresh.snapshots.some(sn => sn.status === "error" || sn.sourceRuns.some(sr => sr.status === "error"));
    const status: RunStatus = anyError ? "partial" : "completed";
    await checkCancelled();
    await repo.saveAnalysis(runId, analysis, companyIds, status);
    return status;
  } catch (err) {
    if (err instanceof Cancelled || abort.signal.aborted) return "cancelled";
    throw err;
  } finally {
    await sub.quit().catch(() => sub.disconnect());
  }
}

const worker = new Worker<ResearchJob>(
  QUEUE,
  async job => {
    const status = await processRun(job.data.runId);
    await publish(job.data.runId, { type: "done", status });
    return { status };
  },
  { connection: redisConnection(), concurrency: CONCURRENCY, lockDuration: 120_000 },
);

worker.on("failed", async (job, err) => {
  if (!job) return;
  console.error(`run ${job.data.runId} attempt ${job.attemptsMade} failed:`, err.message);
  // Out of retries: mark failed so the UI stops waiting. Earlier attempts' areas stay saved.
  if (job.attemptsMade >= (job.opts.attempts ?? 1)) {
    await repo.setRunStatus(job.data.runId, "failed", { error: err.message.slice(0, 500), finishedAt: new Date() }).catch(() => {});
    await publish(job.data.runId, { type: "done", status: "failed" }).catch(() => {});
  }
});
worker.on("ready", () => console.log(`Worker ready (concurrency ${CONCURRENCY})`));

async function shutdown() {
  await worker.close();
  await closeQueue();
  await closeDb();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
