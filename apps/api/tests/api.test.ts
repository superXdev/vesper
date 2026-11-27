// Pins the HTTP behaviour of the API against a real Postgres and Redis (see vitest.config.ts).
import { db, schema as s } from "@vesper/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { closeQueue, publish, researchQueue } from "../src/queue.js";
import { EVIDENCE_LIMIT } from "../src/evidence.js";
import { defaultWorkspace, resetWorkspaceCache } from "@vesper/db";
import { resetDb } from "./helpers.js";

const json = (method: string, body?: unknown) => ({ method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const call = async <T = any>(path: string, init?: RequestInit) => {
  const res = await app.request(path, init);
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
};

async function createResearch(body: Record<string, unknown> = { target: "example.com", competitors: ["rival.com"] }) {
  const res = await call<{ researchId: string; runId: string }>("/api/research", json("POST", body));
  expect(res.status).toBe(201);
  return res.body;
}

/** Give a run a finished target snapshot with evidence and an analysis, as the worker would. */
async function finishRun(runId: string, analysis: Record<string, unknown> = {}) {
  const snaps = await db.query.snapshots.findMany({ where: eq(s.snapshots.runId, runId) });
  for (const sn of snaps) {
    await db.insert(s.evidence).values([
      { snapshotId: sn.id, ref: `${sn.prefix}1`, area: "website", source: "website", kind: "observation", title: "Homepage positioning: x", method: "m", reliability: "high", observedAt: new Date(), data: { metaDescription: "d" } },
      { snapshotId: sn.id, ref: `${sn.prefix}2`, area: "seo", source: "seo", kind: "observation", title: "Sitemap", method: "m", reliability: "high", observedAt: new Date(), data: null },
    ]);
    await db.update(s.snapshots).set({ status: "ok", finishedAt: new Date(), credits: 3 }).where(eq(s.snapshots.id, sn.id));
  }
  await db.update(s.runs).set({ status: "completed", finishedAt: new Date(), analysis: { generatedBy: "rules", insights: [], opportunities: [], changes: [], hasPrevious: false, ...analysis } as never }).where(eq(s.runs.id, runId));
}

beforeEach(async () => {
  await resetDb();
  await researchQueue().obliterate({ force: true });
});
afterAll(async () => {
  await closeQueue();
});

describe("research", () => {
  it("creates research with a queued run, snapshots and pending areas per scope", async () => {
    const { researchId, runId } = await createResearch({ target: "https://www.example.com/pricing", competitors: ["rival.com", "example.com", "rival.com"], scope: "ads_creative" });
    const research = await call(`/api/research/${researchId}`);
    expect(research.body.target.domain).toBe("example.com");
    expect(research.body.competitors.map((c: any) => c.domain)).toEqual(["rival.com"]);
    expect(research.body.latestRun.id).toBe(runId);

    const run = await call(`/api/runs/${runId}`);
    expect(run.body.status).toBe("queued");
    expect(run.body.progress.map((p: any) => [p.prefix, p.domain, p.role])).toEqual([
      ["A", "example.com", "target"],
      ["B", "rival.com", "competitor"],
    ]);
    expect(run.body.progress[0].areas.map((a: any) => a.area)).toEqual(["website", "paid", "social"]);
    expect(await researchQueue().getJob(runId)).toBeTruthy();
  });

  it("stores the requested AI provider on the first run", async () => {
    const { runId } = await createResearch({ target: "example.com", aiProvider: "anthropic", aiModel: "claude-x" });
    const row = await db.query.runs.findFirst({ where: eq(s.runs.id, runId) });
    expect(row).toMatchObject({ aiProvider: "anthropic", aiModel: "claude-x" });
  });

  it("rejects invalid input with one readable message", async () => {
    expect(await call("/api/research", json("POST", { target: "x" }))).toMatchObject({ status: 400, body: { error: expect.stringContaining("target") } });
    expect((await call("/api/research", json("POST", { target: "https://apps.apple.com/us/app/x/id123" }))).status).toBe(400);
    expect((await call("/api/research", json("POST", { target: "a.com", competitors: ["b.com", "c.com", "d.com", "e.com", "f.com"] }))).status).toBe(400);
    expect((await call("/api/research/not-a-uuid")).status).toBe(400);
    expect((await call("/api/research/00000000-0000-0000-0000-000000000000")).status).toBe(404);
  });

  it("deduplicates companies across research and lists newest first", async () => {
    await createResearch({ target: "example.com" });
    await createResearch({ target: "other.com", competitors: ["example.com"] });
    const list = await call("/api/research");
    expect(list.body.map((r: any) => r.target.domain)).toEqual(["other.com", "example.com"]);
    expect(await db.$count(s.companies)).toBe(2);
    expect(await db.$count(s.workspaces)).toBe(1);
  });

  it("refuses a refresh while a run is active, allows it once finished", async () => {
    const { researchId, runId } = await createResearch();
    expect(await call(`/api/research/${researchId}/refresh`, json("POST", {}))).toMatchObject({ status: 409 });
    await finishRun(runId);
    const refreshed = await call(`/api/research/${researchId}/refresh`, json("POST", { aiProvider: "openai" }));
    expect(refreshed.status).toBe(201);
    expect((await db.query.runs.findFirst({ where: eq(s.runs.id, refreshed.body.runId) }))?.aiProvider).toBe("openai");
  });

  it("only deletes research with no active run", async () => {
    const { researchId, runId } = await createResearch();
    expect((await call(`/api/research/${researchId}`, { method: "DELETE" })).status).toBe(409);
    await call(`/api/runs/${runId}/cancel`, { method: "POST" });
    expect((await call(`/api/research/${researchId}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(`/api/research/${researchId}`)).status).toBe(404);
  });

  it("exports the latest finished run as markdown or json", async () => {
    const { researchId, runId } = await createResearch();
    expect((await call(`/api/research/${researchId}/export`)).status).toBe(404);
    await finishRun(runId, { profiles: [], comparison: null, limitations: [] });
    const md = await app.request(`/api/research/${researchId}/export?format=json`);
    expect(md.status).toBe(200);
    expect(md.headers.get("content-disposition")).toMatch(/example\.com-\d{4}-\d{2}-\d{2}\.json/);
    const body = (await md.json()) as any;
    expect(body.evidence.map((e: any) => e.ref)).toEqual(["A1", "A2", "B1", "B2"]);
  });
});

describe("runs", () => {
  it("cancels an active run once and marks unfinished areas skipped", async () => {
    const { runId } = await createResearch();
    expect(await call(`/api/runs/${runId}/cancel`, { method: "POST" })).toMatchObject({ body: { cancelled: true } });
    expect(await call(`/api/runs/${runId}/cancel`, { method: "POST" })).toMatchObject({ body: { cancelled: false } });
    const run = await call(`/api/runs/${runId}`);
    expect(run.body.status).toBe("cancelled");
    expect(run.body.progress.flatMap((p: any) => p.areas.map((a: any) => a.status))).toSatisfy((xs: string[]) => xs.every(x => x === "skipped"));
    expect((await call("/api/runs/00000000-0000-0000-0000-000000000000/cancel", { method: "POST" })).status).toBe(404);
  });

  it("filters evidence by refs, area and domain", async () => {
    const { runId } = await createResearch();
    await finishRun(runId);
    const refs = await call(`/api/runs/${runId}/evidence?refs=a1,B2,zz,`);
    expect(refs.body.map((e: any) => e.ref)).toEqual(["A1", "B2"]);
    expect(refs.body[0]).toMatchObject({ domain: "example.com", area: "website", ageDays: 0 });
    expect(refs.body[0].id).toBeUndefined();
    expect((await call(`/api/runs/${runId}/evidence?area=seo`)).body.map((e: any) => e.ref)).toEqual(["A2", "B2"]);
    expect((await call(`/api/runs/${runId}/evidence?domain=rival.com`)).body.map((e: any) => e.ref)).toEqual(["B1", "B2"]);
    const run = await call(`/api/runs/${runId}`);
    expect(run.body.sourcesChecked).toBe(4);
  });

  it("flags truncated evidence lists", async () => {
    const { runId } = await createResearch({ target: "example.com" });
    const [snap] = await db.query.snapshots.findMany({ where: eq(s.snapshots.runId, runId) });
    await db.insert(s.evidence).values(
      Array.from({ length: EVIDENCE_LIMIT + 1 }, (_, i) => ({ snapshotId: snap!.id, ref: `A${i + 1}`, area: "seo", source: "seo", kind: "observation" as const, title: "t", method: "m", reliability: "high" as const, observedAt: new Date(), data: null })),
    );
    const res = await app.request(`/api/runs/${runId}/evidence`);
    expect(res.headers.get("x-truncated")).toBe("true");
    expect(((await res.json()) as unknown[]).length).toBe(EVIDENCE_LIMIT);
    expect((await app.request(`/api/runs/${runId}/evidence?refs=A1`)).headers.get("x-truncated")).toBeNull();
  });

  it("streams live events to several clients over one subscriber, ending on done", async () => {
    const { runId } = await createResearch();
    const open = () => app.request(`/api/runs/${runId}/events`);
    const [a, b] = await Promise.all([open(), open()]);
    // Give both streams time to subscribe before publishing.
    await new Promise(r => setTimeout(r, 300));
    await publish(runId, { type: "message", message: "hello" });
    await publish(runId, { type: "done", status: "completed" });
    for (const res of [a, b]) {
      const text = await res.text();
      expect(text.indexOf("event: snapshot")).toBeLessThan(text.indexOf("event: message"));
      expect(text).toContain('"message":"hello"');
      expect(text).toContain("event: done");
    }
  });

  it("sends a snapshot then done for a finished run over SSE", async () => {
    const { runId } = await createResearch();
    await finishRun(runId);
    const res = await app.request(`/api/runs/${runId}/events`);
    const text = await res.text();
    expect(text).toContain("event: snapshot");
  });
});

describe("workspace", () => {
  it("creates exactly one default workspace under concurrent first use", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, async () => {
        resetWorkspaceCache();
        return defaultWorkspace();
      }),
    );
    expect(new Set(results.map(r => r.workspaceId)).size).toBe(1);
    expect(await db.$count(s.workspaces)).toBe(1);
    expect(await db.$count(s.projects)).toBe(1);
  });
});

describe("experiments", () => {
  it("creates, updates, lists and deletes", async () => {
    const created = await call("/api/experiments", json("POST", { title: "T", goal: "G", hypothesis: "H", tasks: ["a"], metrics: ["m"] }));
    expect(created).toMatchObject({ status: 201, body: { title: "T", tasks: [{ text: "a", done: false }], status: "planned", company: null, runId: null } });
    const id = created.body.id;
    const patched = await call(`/api/experiments/${id}`, json("PATCH", { status: "running", tasks: [{ text: "a", done: true }] }));
    expect(patched.body).toMatchObject({ status: "running", tasks: [{ text: "a", done: true }] });
    expect((await call("/api/experiments")).body).toHaveLength(1);
    expect((await call(`/api/experiments/${id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(`/api/experiments/${id}`)).status).toBe(404);
  });

  it("creates one experiment per opportunity, linked to the run and company", async () => {
    const { researchId, runId } = await createResearch();
    await finishRun(runId);
    const [opp] = await db
      .insert(s.opportunities)
      .values({ runId, title: "O", whyItExists: "w", marketPattern: "p", potential: "high", confidence: "medium", effort: "low", suggestedExperiment: { title: "E", goal: "g", hypothesis: "h", tasks: ["t1"], metrics: ["m1"], durationDays: 14 }, evidenceRefs: ["A1"], generatedBy: "rules" })
      .returning();
    const a = await call(`/api/opportunities/${opp!.id}/experiment`, { method: "POST" });
    const b = await call(`/api/opportunities/${opp!.id}/experiment`, { method: "POST" });
    expect(a.body.id).toBe(b.body.id);
    expect(a.body).toMatchObject({ title: "E", runId, researchId, durationDays: 14, evidenceRefs: ["A1"], company: { domain: "example.com" } });
    expect((await call(`/api/experiments?research=${researchId}`)).body).toHaveLength(1);
  });
});

describe("monitor and usage", () => {
  it("lists watched companies with material target changes only", async () => {
    const { researchId, runId } = await createResearch();
    await finishRun(runId, {
      hasPrevious: true,
      changes: [
        { domain: "example.com", material: true, title: "big" },
        { domain: "example.com", material: false, title: "small" },
        { domain: "rival.com", material: true, title: "other" },
      ],
    });
    const target = await db.query.companies.findFirst({ where: eq(s.companies.domain, "example.com") });
    expect((await call(`/api/companies/${target!.id}/watch`, json("PUT", { watched: true }))).status).toBe(200);
    const m = await call("/api/monitor");
    expect(m.body).toHaveLength(1);
    expect(m.body[0]).toMatchObject({ researchId, runStatus: "completed", hasPrevious: true, company: { domain: "example.com", watched: true } });
    expect(m.body[0].changes.map((c: any) => c.title)).toEqual(["big"]);
    expect((await call("/api/companies/00000000-0000-0000-0000-000000000000/watch", json("PUT", { watched: true }))).status).toBe(404);
  });

  it("counts this month's usage", async () => {
    const { runId } = await createResearch();
    await finishRun(runId);
    await call("/api/experiments", json("POST", { title: "T", goal: "G", hypothesis: "H" }));
    expect((await call("/api/usage")).body).toMatchObject({ runs: 1, companiesResearched: 2, scrapeCreatorsCredits: 6, savedCompanies: 2, experiments: 1 });
  });
});
