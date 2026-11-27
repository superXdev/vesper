// HTTP routes. Every input is validated with zod at this trust boundary.
import { zValidator as zv } from "@hono/zod-validator";
import { detectProviders, discoverCompetitors, providerFromEnv, PROVIDERS, renderMarkdown, TERMINAL, type CompetitorSuggestions, type ProviderId, type RunEvent } from "@vesper/core";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { enqueueRun, publishCancel, subscribe } from "./queue.js";
import * as repo from "./repo.js";
import { HttpError } from "./repo.js";
import * as ws from "./workspace.js";

/** zValidator that answers 400 with one readable message instead of a raw ZodError. */
const zValidator = <T extends z.ZodType, K extends "json" | "query" | "param">(target: K, schema: T) =>
  zv(target, schema, (result, c) => {
    if (!result.success) {
      const issue = result.error.issues[0];
      const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return c.json({ error: `${where}${issue?.message ?? "Invalid request"}` }, 400);
    }
  });

const uuid = z.object({ id: z.uuid() });
const scope = z.enum(["full", "strategy", "channels", "seo_content", "ads_creative", "pricing_positioning"]);
const provider = z.enum(PROVIDERS as [string, ...string[]]);
const model = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/\[\]@-]{0,120}$/, "Invalid model name");

const createResearch = z.object({
  target: z.string().min(3).max(253),
  competitors: z.array(z.string().min(3).max(253)).max(repo.MAX_COMPETITORS).optional(),
  scope: scope.optional(),
  aiProvider: provider.optional(),
  aiModel: model.optional(),
});
const refresh = z.object({ aiProvider: provider.optional(), aiModel: model.optional() }).optional();
const suggestCompetitors = z.object({ target: z.string().min(3).max(253), aiProvider: provider.optional(), aiModel: model.optional() });
const evidenceQuery = z.object({ refs: z.string().max(2000).optional(), area: z.string().max(40).optional(), domain: z.string().max(253).optional() });
const exportQuery = z.object({ format: z.enum(["md", "json"]).default("md"), detail: z.enum(["brief", "detailed"]).default("brief"), run: z.uuid().optional() });
const task = z.object({ text: z.string().min(1).max(500), done: z.boolean() });
const experimentPatch = z.object({
  title: z.string().min(1).max(300).optional(),
  goal: z.string().max(2000).optional(),
  hypothesis: z.string().max(2000).optional(),
  status: z.enum(["planned", "running", "done", "dropped"]).optional(),
  tasks: z.array(task).max(50).optional(),
  metrics: z.array(z.string().max(300)).max(20).optional(),
  durationDays: z.number().int().min(1).max(365).nullable().optional(),
});
const experimentCreate = z.object({
  title: z.string().min(1).max(300),
  goal: z.string().max(2000),
  hypothesis: z.string().max(2000),
  tasks: z.array(z.string().max(500)).max(50).optional(),
  metrics: z.array(z.string().max(300)).max(20).optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  researchId: z.uuid().optional(),
});

const origins = (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(",").map(s => s.trim());

export const app = new Hono()
  .use(logger())
  .use(secureHeaders())
  .use("/api/*", cors({ origin: origins, allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"] }))
  .onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: "Internal error" }, 500);
  })
  .get("/api/health", c => c.json({ status: "ok" }))
  .get("/api/providers", async c => c.json({ default: process.env.AI_PROVIDER || "none", providers: await detectProviders(), scrapeCreators: Boolean(process.env.SCRAPECREATORS_API_KEY) }))

  // ---- Research ----
  /** Ranked competitor suggestions for a company, shown before research starts so the user picks who to compare. */
  .post("/api/competitors/suggest", zValidator("json", suggestCompetitors), async c => {
    const body = c.req.valid("json");
    const { domain } = repo.normalizeDomain(body.target);
    let engine;
    try {
      engine = providerFromEnv(body.aiProvider as ProviderId | undefined, body.aiModel);
    } catch (err) {
      return c.json<CompetitorSuggestions>({ target: { domain, name: domain }, suggestions: [], note: `Could not suggest competitors: ${(err as Error).message}` });
    }
    const signal = AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(180_000)]);
    return c.json<CompetitorSuggestions>(await discoverCompetitors(domain, { provider: engine, signal }));
  })
  .get("/api/research", async c => c.json(await repo.listResearch()))
  .post("/api/research", zValidator("json", createResearch), async c => {
    const body = c.req.valid("json");
    const { researchId, runId } = await repo.createResearch(body);
    if (body.aiProvider || body.aiModel) await repo.setRunStatus(runId, "queued", { aiProvider: body.aiProvider, aiModel: body.aiModel ?? null });
    await enqueueRun(runId);
    return c.json({ researchId, runId }, 201);
  })
  .get("/api/research/:id", zValidator("param", uuid), async c => c.json(await repo.getResearch(c.req.valid("param").id)))
  .delete("/api/research/:id", zValidator("param", uuid), async c => {
    await repo.deleteResearch(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/api/research/:id/refresh", zValidator("param", uuid), zValidator("json", refresh), async c => {
    const body = c.req.valid("json");
    const runId = await repo.createRun(c.req.valid("param").id, { aiProvider: body?.aiProvider, aiModel: body?.aiModel });
    await enqueueRun(runId);
    return c.json({ runId }, 201);
  })
  .get("/api/research/:id/export", zValidator("param", uuid), zValidator("query", exportQuery), async c => {
    const { id } = c.req.valid("param");
    const q = c.req.valid("query");
    const research = await repo.getResearch(id);
    const run = q.run ? await repo.getRunRow(q.run) : await repo.latestRunFor(id, true);
    if (!run || run.researchId !== id || !run.analysis) throw new HttpError(404, "No finished research run to export yet");
    const detail = await repo.getRun(run.id);
    const evidence = await repo.runEvidence(run.id);
    const name = `${research.target.domain}-${run.createdAt.toISOString().slice(0, 10)}`;
    if (q.format === "json") {
      c.header("content-disposition", `attachment; filename="${name}.json"`);
      return c.json({ research, run: { ...detail, progress: detail.progress }, evidence });
    }
    c.header("content-type", "text/markdown; charset=utf-8");
    c.header("content-disposition", `attachment; filename="${name}.md"`);
    return c.body(renderMarkdown(detail.analysis!, { detail: q.detail, evidence, generatedAt: detail.finishedAt ?? detail.createdAt }));
  })

  // ---- Runs ----
  .get("/api/runs/:id", zValidator("param", uuid), async c => c.json(await repo.getRun(c.req.valid("param").id)))
  .post("/api/runs/:id/cancel", zValidator("param", uuid), async c => {
    const { id } = c.req.valid("param");
    const cancelled = await repo.cancelRun(id);
    if (cancelled) await publishCancel(id);
    return c.json({ cancelled });
  })
  .get("/api/runs/:id/evidence", zValidator("param", uuid), zValidator("query", evidenceQuery), async c => {
    const q = c.req.valid("query");
    const refs = q.refs?.split(",").map(r => r.trim()).filter(r => /^[A-Ea-e]\d{1,5}$/.test(r));
    return c.json(await repo.runEvidence(c.req.valid("param").id, { refs, area: q.area, domain: q.domain }));
  })
  /** Organic social posts and videos per company, most viewed first. */
  .get("/api/runs/:id/content", zValidator("param", uuid), async c => c.json(await repo.runContent(c.req.valid("param").id)))
  /** Server-sent progress. Sends a snapshot first, then live events until the run finishes. */
  .get("/api/runs/:id/events", zValidator("param", uuid), async c => {
    const { id } = c.req.valid("param");
    const first = await repo.getRun(id);
    return streamSSE(c, async stream => {
      await stream.writeSSE({ event: "snapshot", data: JSON.stringify(first) });
      if (TERMINAL.includes(first.status)) return;
      let finished = false;
      const queue: RunEvent[] = [];
      let wake: (() => void) | undefined;
      const unsubscribe = await subscribe(id, e => {
        queue.push(e);
        wake?.();
      });
      stream.onAbort(() => {
        finished = true;
        wake?.();
      });
      // Re-check after subscribing so a run that finished in between isn't missed.
      const again = await repo.getRunRow(id);
      if (again && TERMINAL.includes(again.status)) queue.push({ type: "done", status: again.status });
      try {
        while (!finished) {
          if (!queue.length) {
            await Promise.race([new Promise<void>(r => (wake = r)), stream.sleep(15_000)]);
            wake = undefined;
            if (!queue.length && !finished) await stream.writeSSE({ event: "ping", data: "" });
            continue;
          }
          const e = queue.shift()!;
          await stream.writeSSE({ event: e.type, data: JSON.stringify(e) });
          if (e.type === "done") finished = true;
        }
      } finally {
        await unsubscribe();
      }
    });
  })

  // ---- Experiments ----
  .get("/api/experiments", zValidator("query", z.object({ research: z.uuid().optional() })), async c => c.json(await ws.listExperiments(c.req.valid("query").research)))
  .post("/api/experiments", zValidator("json", experimentCreate), async c => c.json(await ws.createExperiment(c.req.valid("json")), 201))
  .get("/api/experiments/:id", zValidator("param", uuid), async c => c.json(await ws.getExperiment(c.req.valid("param").id)))
  .patch("/api/experiments/:id", zValidator("param", uuid), zValidator("json", experimentPatch), async c => c.json(await ws.updateExperiment(c.req.valid("param").id, c.req.valid("json"))))
  .delete("/api/experiments/:id", zValidator("param", uuid), async c => {
    await ws.deleteExperiment(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/api/opportunities/:id/experiment", zValidator("param", uuid), async c => c.json(await ws.createFromOpportunity(c.req.valid("param").id), 201))

  // ---- Monitoring and usage ----
  .get("/api/monitor", async c => c.json(await ws.monitor()))
  .put("/api/companies/:id/watch", zValidator("param", uuid), zValidator("json", z.object({ watched: z.boolean() })), async c => {
    await ws.setWatched(c.req.valid("param").id, c.req.valid("json").watched);
    return c.json({ ok: true });
  })
  .get("/api/usage", async c => c.json(await ws.usage()));

export type AppType = typeof app;
