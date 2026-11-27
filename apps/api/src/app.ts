// HTTP routes. Every input is validated with zod at this trust boundary (see schemas.ts).
import { detectProviders, discoverCompetitors, providerFromEnv, renderMarkdown, type CompetitorSuggestions, type ProviderId } from "@vesper/core";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { HttpError } from "./errors.js";
import { runContent, runEvidence } from "./evidence.js";
import { enqueueRun, publishCancel } from "./queue.js";
import * as research from "./research.js";
import { streamRunEvents } from "./run-events.js";
import * as runs from "./runs.js";
import * as v from "./schemas.js";
import { zValidator } from "./schemas.js";
import * as ws from "./workspace.js";

const origins = (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(",").map(s => s.trim());

export const app = new Hono()
  .use(logger())
  .use(secureHeaders())
  .use("/api/*", cors({ origin: origins, allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"], exposeHeaders: ["X-Truncated"] }))
  .onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: "Internal error" }, 500);
  })
  .get("/api/health", c => c.json({ status: "ok" }))
  .get("/api/providers", async c => c.json({ default: process.env.AI_PROVIDER || "none", providers: await detectProviders(), scrapeCreators: Boolean(process.env.SCRAPECREATORS_API_KEY) }))

  // ---- Research ----
  /** Ranked competitor suggestions for a company, shown before research starts so the user picks who to compare. */
  .post("/api/competitors/suggest", zValidator("json", v.suggestCompetitors), async c => {
    const body = c.req.valid("json");
    const { domain } = research.normalizeDomain(body.target);
    let engine;
    try {
      engine = providerFromEnv(body.aiProvider as ProviderId | undefined, body.aiModel);
    } catch (err) {
      return c.json<CompetitorSuggestions>({ target: { domain, name: domain }, suggestions: [], note: `Could not suggest competitors: ${(err as Error).message}` });
    }
    const signal = AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(180_000)]);
    return c.json<CompetitorSuggestions>(await discoverCompetitors(domain, { provider: engine, signal }));
  })
  .get("/api/research", async c => c.json(await research.listResearch()))
  .post("/api/research", zValidator("json", v.createResearch), async c => {
    const { researchId, runId } = await research.createResearch(c.req.valid("json"));
    await enqueueRun(runId);
    return c.json({ researchId, runId }, 201);
  })
  .get("/api/research/:id", zValidator("param", v.idParam), async c => c.json(await research.getResearch(c.req.valid("param").id)))
  .delete("/api/research/:id", zValidator("param", v.idParam), async c => {
    await research.deleteResearch(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/api/research/:id/refresh", zValidator("param", v.idParam), zValidator("json", v.refresh), async c => {
    const runId = await research.createRun(c.req.valid("param").id, c.req.valid("json") ?? {});
    await enqueueRun(runId);
    return c.json({ runId }, 201);
  })
  .get("/api/research/:id/export", zValidator("param", v.idParam), zValidator("query", v.exportQuery), async c => {
    const { id } = c.req.valid("param");
    const q = c.req.valid("query");
    const detail = await research.getResearch(id);
    const run = q.run ? await runs.getRunRow(q.run) : await runs.latestRunFor(id, true);
    if (!run || run.researchId !== id || !run.analysis) throw new HttpError(404, "No finished research run to export yet");
    const [runDetail, evidence] = await Promise.all([runs.getRun(run.id), runEvidence(run.id)]);
    const name = `${detail.target.domain}-${run.createdAt.toISOString().slice(0, 10)}`;
    if (q.format === "json") {
      c.header("content-disposition", `attachment; filename="${name}.json"`);
      return c.json({ research: detail, run: runDetail, evidence: evidence.items });
    }
    c.header("content-type", "text/markdown; charset=utf-8");
    c.header("content-disposition", `attachment; filename="${name}.md"`);
    return c.body(renderMarkdown(runDetail.analysis!, { detail: q.detail, evidence: evidence.items, generatedAt: runDetail.finishedAt ?? runDetail.createdAt }));
  })

  // ---- Runs ----
  .get("/api/runs/:id", zValidator("param", v.idParam), async c => c.json(await runs.getRun(c.req.valid("param").id)))
  .post("/api/runs/:id/cancel", zValidator("param", v.idParam), async c => {
    const { id } = c.req.valid("param");
    const cancelled = await runs.cancelRun(id);
    if (cancelled) await publishCancel(id);
    return c.json({ cancelled });
  })
  /** Evidence of a run, sorted by ref. X-Truncated: true when more rows matched than were returned. */
  .get("/api/runs/:id/evidence", zValidator("param", v.idParam), zValidator("query", v.evidenceQuery), async c => {
    const { items, truncated } = await runEvidence(c.req.valid("param").id, c.req.valid("query"));
    if (truncated) c.header("x-truncated", "true");
    return c.json(items);
  })
  /** Organic social posts and videos per company, most viewed first. */
  .get("/api/runs/:id/content", zValidator("param", v.idParam), async c => c.json(await runContent(c.req.valid("param").id)))
  .get("/api/runs/:id/events", zValidator("param", v.idParam), c => streamRunEvents(c, c.req.valid("param").id))

  // ---- Experiments ----
  .get("/api/experiments", zValidator("query", v.experimentQuery), async c => c.json(await ws.listExperiments(c.req.valid("query").research)))
  .post("/api/experiments", zValidator("json", v.experimentCreate), async c => c.json(await ws.createExperiment(c.req.valid("json")), 201))
  .get("/api/experiments/:id", zValidator("param", v.idParam), async c => c.json(await ws.getExperiment(c.req.valid("param").id)))
  .patch("/api/experiments/:id", zValidator("param", v.idParam), zValidator("json", v.experimentPatch), async c => c.json(await ws.updateExperiment(c.req.valid("param").id, c.req.valid("json"))))
  .delete("/api/experiments/:id", zValidator("param", v.idParam), async c => {
    await ws.deleteExperiment(c.req.valid("param").id);
    return c.body(null, 204);
  })
  .post("/api/opportunities/:id/experiment", zValidator("param", v.idParam), async c => c.json(await ws.createFromOpportunity(c.req.valid("param").id), 201))

  // ---- Monitoring and usage ----
  .get("/api/monitor", async c => c.json(await ws.monitor()))
  .put("/api/companies/:id/watch", zValidator("param", v.idParam), zValidator("json", v.watchBody), async c => {
    await ws.setWatched(c.req.valid("param").id, c.req.valid("json").watched);
    return c.json({ ok: true });
  })
  .get("/api/usage", async c => c.json(await ws.usage()));

export type AppType = typeof app;
