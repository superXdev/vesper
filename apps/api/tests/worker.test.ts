// Pins processRun: resume from saved areas, persistence per area, final status. Network collection is mocked.
import type { AreaResult, CollectOptions } from "@vesper/core";
import { db, schema as s } from "@vesper/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.js";
import { closeQueue, researchQueue } from "../src/queue.js";
import { processRun } from "../src/run-processor.js";
import { resetDb } from "./helpers.js";

const calls: { domain: string; opts: CollectOptions }[] = [];
/** Areas the mock reports as errors, per domain. */
let failing: Record<string, string[]> = {};

vi.mock("@vesper/core", async importOriginal => {
  const real = await importOriginal<typeof import("@vesper/core")>();
  return {
    ...real,
    collectCompany: vi.fn(async (domain: string, opts: CollectOptions) => {
      calls.push({ domain, opts });
      const counter = { n: opts.startSeq ?? 0 };
      const found = { socials: {}, people: [], appStoreIds: [], playIds: [], logos: [], founderHints: [], brandName: `${domain} brand`, ...opts.found } as any;
      if (!opts.done?.includes("website") && !failing[domain]?.includes("website")) found.description = `${domain} description`;
      const areas = (opts.only ?? real.AREAS).filter(a => !opts.done?.includes(a));
      for (const area of areas) {
        await opts.onArea?.(area, "running", undefined, found);
        const bad = failing[domain]?.includes(area);
        const result: AreaResult = {
          area,
          state: bad ? "error" : "ok",
          reason: bad ? "boom" : undefined,
          ms: 1,
          evidence: bad
            ? []
            : [
                {
                  id: `${opts.prefix}${++counter.n}`,
                  source: area === "website" ? "website" : "seo",
                  kind: "observation",
                  title: area === "website" ? `Homepage positioning: "${domain}"` : `${area} fact`,
                  observedAt: new Date().toISOString(),
                  data: area === "website" ? { metaDescription: `${domain} description` } : null,
                  area,
                  method: "mock",
                  reliability: "high",
                },
              ],
          unknowns: bad ? [{ channel: "seo", reason: "could not check", area }] : [],
          content: [],
          creditsSpent: 2,
        };
        await opts.onArea?.(area, result.state, result, found);
      }
      return { brand: `${domain} brand`, description: found.description, identity: { logo: `https://${domain}/logo.svg`, logos: [], founders: [] }, content: [], credits: 2 } as never;
    }),
  };
});

const post = (path: string, body: unknown) => app.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function newRun(scope = "pricing_positioning") {
  const res = await post("/api/research", { target: "example.com", competitors: ["rival.com"], scope });
  return (await res.json()) as { researchId: string; runId: string };
}

beforeEach(async () => {
  await resetDb();
  await researchQueue().obliterate({ force: true });
  calls.length = 0;
  failing = {};
});
afterAll(async () => {
  await closeQueue();
});

describe("processRun", () => {
  it("collects every area, analyzes and completes", async () => {
    const { runId } = await newRun();
    expect(await processRun(runId)).toBe("completed");
    const run = await db.query.runs.findFirst({ where: eq(s.runs.id, runId) });
    expect(run).toMatchObject({ status: "completed", aiProvider: "none" });
    expect(run?.analysis).toBeTruthy();
    expect(calls.map(c => [c.domain, c.opts.prefix, c.opts.only])).toEqual([
      ["example.com", "A", ["website", "seo", "history"]],
      ["rival.com", "B", ["website", "seo", "history"]],
    ]);
    const company = await db.query.companies.findFirst({ where: eq(s.companies.domain, "example.com") });
    expect(company).toMatchObject({ name: "example.com brand", description: "example.com description", logoUrl: "https://example.com/logo.svg" });
    const snaps = await db.query.snapshots.findMany({ where: eq(s.snapshots.runId, runId) });
    expect(snaps.every(sn => sn.status === "ok" && sn.finishedAt && Array.isArray(sn.scorecard) && sn.credits === 2)).toBe(true);
    expect(await db.$count(s.evidence)).toBe(6);
  });

  it("resumes: skips areas already saved and numbers refs after the highest stored", async () => {
    const { runId } = await newRun();
    const target = (await db.query.snapshots.findMany({ where: eq(s.snapshots.runId, runId), with: { company: true } })).find(sn => sn.company.domain === "example.com")!;
    await db.insert(s.evidence).values({ snapshotId: target.id, ref: "A7", area: "website", source: "website", kind: "observation", title: "Homepage positioning: old", method: "m", reliability: "high", observedAt: new Date(), data: null });
    await db.update(s.sourceRuns).set({ status: "ok" }).where(and(eq(s.sourceRuns.snapshotId, target.id), eq(s.sourceRuns.area, "website")));
    await db.update(s.snapshots).set({ discovered: { socials: { x: "ex" }, people: [], appStoreIds: [], playIds: [], logos: [], founderHints: [], description: "saved description" } }).where(eq(s.snapshots.id, target.id));

    expect(await processRun(runId)).toBe("completed");
    const a = calls.find(c => c.domain === "example.com")!.opts;
    expect(a.done).toEqual(["website"]);
    expect(a.startSeq).toBe(7);
    expect(a.found?.socials).toEqual({ x: "ex" });
    const refs = (await db.select({ ref: s.evidence.ref }).from(s.evidence).where(eq(s.evidence.snapshotId, target.id))).map(r => r.ref).sort();
    expect(refs).toEqual(["A7", "A8", "A9"]);
    // The website area didn't run again, so the description comes from the saved discovered handles.
    expect((await db.query.companies.findFirst({ where: eq(s.companies.domain, "example.com") }))?.description).toBe("saved description");
  });

  it("is partial when a non-target area failed", async () => {
    failing = { "rival.com": ["seo"] };
    const { runId } = await newRun();
    expect(await processRun(runId)).toBe("partial");
    expect(await db.$count(s.unknowns)).toBe(1);
  });

  it("fails with the website reason when the target has no evidence", async () => {
    failing = { "example.com": ["website", "seo", "history"] };
    const { runId } = await newRun();
    expect(await processRun(runId)).toBe("failed");
    expect((await db.query.runs.findFirst({ where: eq(s.runs.id, runId) }))?.error).toBe("boom");
  });

  it("returns early for a cancelled or finished run", async () => {
    const { runId } = await newRun();
    await app.request(`/api/runs/${runId}/cancel`, { method: "POST" });
    expect(await processRun(runId)).toBe("cancelled");
    expect(calls).toHaveLength(0);
    expect(await processRun("00000000-0000-0000-0000-000000000000")).toBe("failed");
  });
});
