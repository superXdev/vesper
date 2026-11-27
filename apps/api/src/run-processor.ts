// Runs one research run: collects each company, persisting every area as it finishes, then analyzes.
// Resumable: on retry or restart, areas already saved as ok/skipped are not collected again.
import { analyze, collectCompany, providerFromEnv, scorecard, storeFrom, type Area, type CompanyInput, type ProviderId, type RunStatus } from "@vesper/core";
import { onCancel, publish } from "./queue.js";
import { SCOPE_AREAS } from "./research.js";
import { getRunRow, setRunStatus } from "./runs.js";
import * as store from "./worker-store.js";
import type { WorkerRun, WorkerSnapshot } from "./worker-store.js";

class Cancelled extends Error {}

interface Cancellation {
  signal: AbortSignal;
  /** Throws Cancelled if the run was cancelled (pub/sub message or database status). */
  check: () => Promise<void>;
  dispose: () => Promise<void>;
}

async function createCancellation(runId: string): Promise<Cancellation> {
  const abort = new AbortController();
  const unsubscribe = await onCancel(runId, () => abort.abort());
  return {
    signal: abort.signal,
    check: async () => {
      if (abort.signal.aborted || (await getRunRow(runId))?.status === "cancelled") {
        abort.abort();
        throw new Cancelled();
      }
    },
    dispose: unsubscribe,
  };
}

const unknownsOf = async (snapshotId: string) => (await store.snapshotUnknowns(snapshotId)).map(u => ({ channel: u.channel, reason: u.reason, manualCheck: u.manualCheck, area: u.area }));

/** Collect the areas this snapshot still needs, then score everything persisted for it. */
async function collectSnapshot(run: WorkerRun, snap: WorkerSnapshot, cancel: Cancellation): Promise<void> {
  const done = snap.sourceRuns.filter(sr => sr.status === "ok" || sr.status === "skipped").map(sr => sr.area as Area);
  let description = snap.discovered?.description;
  if (snap.sourceRuns.some(sr => !done.includes(sr.area as Area))) {
    const c = await collectCompany(snap.company.domain, {
      prefix: snap.prefix,
      done,
      found: snap.discovered ?? undefined,
      startSeq: await store.maxRefSeq(snap.id),
      only: SCOPE_AREAS[run.research.scope],
      signal: cancel.signal,
      onArea: async (area, state, result, found) => {
        await cancel.check();
        if (state === "running") await store.markArea(snap.id, area, "running");
        else if (result) await store.saveArea(snap.id, result, found);
        await publish(run.id, { type: "area", companyId: snap.companyId, domain: snap.company.domain, area, label: area, status: state, reason: result?.reason, evidenceCount: result?.evidence.length ?? 0 });
      },
    });
    description = c.description ?? description;
    // Identity and review content come from the collection that just ran.
    await store.finishSnapshot(snap.id, { brand: c.brand, identity: c.identity, content: c.content, credits: c.credits });
    await store.updateCompany(snap.companyId, { name: c.brand, logoUrl: c.identity.logo ?? null, ...(description ? { description } : {}) });
  } else if (description) {
    await store.updateCompany(snap.companyId, { description });
  }
  // Scorecard from everything persisted for this snapshot (includes areas from earlier attempts).
  const [evidence, unknowns] = await Promise.all([store.snapshotEvidence(snap.id), unknownsOf(snap.id)]);
  const card = scorecard(storeFrom(snap.prefix, evidence as never, unknowns.map(u => ({ channel: u.channel, reason: u.reason, manualCheck: u.manualCheck ?? undefined }))));
  await store.finishSnapshot(snap.id, { scorecard: card, status: evidence.length ? "ok" : "error" });
}

/** Everything analyze() needs about one company, loaded from the database. */
async function analysisInput(run: WorkerRun, snap: WorkerSnapshot): Promise<CompanyInput> {
  const [evidence, unknowns, previous] = await Promise.all([store.snapshotEvidence(snap.id), unknownsOf(snap.id), store.previousSnapshot(snap.companyId, snap.createdAt, run.id)]);
  return {
    domain: snap.company.domain,
    brand: snap.brand ?? snap.company.name,
    role: snap.role,
    evidence,
    unknowns,
    scorecard: snap.scorecard ?? [],
    areas: snap.sourceRuns.map(sr => ({ area: sr.area, state: sr.status, reason: sr.reason })),
    previous,
  };
}

/** Analyze the collected run and save the result. Fails the run if the target has no evidence. */
async function analyzeRun(run: WorkerRun, cancel: Cancellation): Promise<RunStatus> {
  await setRunStatus(run.id, "analyzing");
  await publish(run.id, { type: "status", status: "analyzing", message: "Finding insights and opportunities" });
  const inputs = await Promise.all(run.snapshots.map(snap => analysisInput(run, snap)));
  const companyIds = new Map(run.snapshots.map(snap => [snap.company.domain, snap.companyId]));

  const target = inputs.find(i => i.role === "target");
  if (!target?.evidence.length) {
    const reason = run.snapshots.find(sn => sn.role === "target")?.sourceRuns.find(sr => sr.area === "website")?.reason ?? "No data could be retrieved for the target company";
    await setRunStatus(run.id, "failed", { error: reason, finishedAt: new Date() });
    return "failed";
  }

  let provider = null;
  try {
    provider = providerFromEnv(run.aiProvider as ProviderId, run.aiModel ?? undefined);
  } catch (err) {
    await publish(run.id, { type: "message", message: `AI provider unavailable, using rule-based analysis: ${(err as Error).message}` });
  }
  const analysis = await analyze(inputs, { provider, signal: cancel.signal, onStatus: message => void publish(run.id, { type: "message", message }) });
  // Partial: usable, but some areas couldn't be retrieved (spec §7: never show the whole research as failed).
  const anyError = run.snapshots.some(sn => sn.status === "error" || sn.sourceRuns.some(sr => sr.status === "error"));
  const status: RunStatus = anyError ? "partial" : "completed";
  await cancel.check();
  await store.saveAnalysis(run.id, analysis, companyIds, status);
  return status;
}

export async function processRun(runId: string): Promise<RunStatus> {
  const run = await store.runForWorker(runId);
  if (!run) return "failed";
  if (run.status === "cancelled" || run.status === "completed" || run.status === "partial") return run.status;

  const cancel = await createCancellation(runId);
  try {
    await setRunStatus(runId, "running", { startedAt: run.startedAt ?? new Date(), error: null });
    await publish(runId, { type: "status", status: "running" });
    // Companies run in parallel; each company's areas also run in parallel inside collectCompany.
    await Promise.all(run.snapshots.map(snap => collectSnapshot(run, snap, cancel)));
    await cancel.check();
    return await analyzeRun((await store.runForWorker(runId))!, cancel);
  } catch (err) {
    if (err instanceof Cancelled || cancel.signal.aborted) return "cancelled";
    throw err;
  } finally {
    await cancel.dispose();
  }
}
