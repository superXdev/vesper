import { describe, expect, it } from "vitest";
import { analyze, changes, compare, opportunities, profileOf, validateAi } from "../src/analyze/index.js";
import type { CompanyInput, EvidenceInput } from "../src/analyze/types.js";
import { scorecard } from "../src/analyze/scorecard.js";
import { storeFrom } from "../src/collect/collect.js";

const ev = (id: string, source: string, title: string, data: unknown, reliability: EvidenceInput["reliability"] = "high"): EvidenceInput => ({
  id,
  source,
  area: source,
  kind: "observation",
  title,
  observedAt: "2026-11-01T00:00:00Z",
  data,
  reliability,
  method: source,
});

function company(domain: string, role: CompanyInput["role"], prefix: string, opts: { comparison?: number; integrations?: number; freePlan?: boolean; seo?: boolean; h1?: string; prices?: string[] } = {}): CompanyInput {
  const evidence: EvidenceInput[] = [ev(`${prefix}1`, "website", `Homepage positioning: "${opts.h1 ?? domain}"`, { h1: [opts.h1 ?? domain], ctas: ["Get started"], metaDescription: `${domain} does things` })];
  evidence.push(ev(`${prefix}2`, "website", "Monetization: x", { freePlan: Boolean(opts.freePlan), prices: opts.prices ?? ["$10/mo"], perSeat: true, pricingPageFound: true }));
  if (opts.seo !== false)
    evidence.push(ev(`${prefix}3`, "seo", "Sitemap: x", { totalUrls: 500, sections: [], patterns: { comparison: opts.comparison ?? 0, alternatives: 0, integrations: opts.integrations ?? 0 }, blogPostsLast90d: 2, locales: [] }));
  const store = storeFrom(prefix, evidence as never, []);
  return { domain, brand: domain.split(".")[0]!, role, evidence, unknowns: [], scorecard: scorecard(store), areas: [{ area: "website", state: "ok" }, { area: "seo", state: opts.seo === false ? "error" : "ok" }] };
}

describe("profile", () => {
  it("treats a $0 price as a free plan", () => {
    const p = profileOf(company("a.com", "target", "A", { prices: ["$0per user", "$10"] }));
    expect(p.pricing.freePlan).toBe(true);
    expect(p.pricing.model).toContain("free plan");
  });

  it("marks categories with no checked source as not_checked, not none", () => {
    const p = profileOf(company("a.com", "target", "A", { seo: false }));
    const seo = p.categories.find(c => c.category === "seo")!;
    expect(seo.coverage).toBe("not_checked");
    expect(seo.signal).toBe("unknown");
    const paid = p.categories.find(c => c.category === "paid")!;
    expect(paid.signal).toBe("unknown");
  });
});

describe("opportunities", () => {
  it("suggests a play competitors use and the target doesn't, citing both sides", () => {
    const target = profileOf(company("t.com", "target", "A"));
    const comp1 = profileOf(company("c1.com", "competitor", "B", { comparison: 30 }));
    const comp2 = profileOf(company("c2.com", "competitor", "C", { comparison: 12 }));
    const opps = opportunities([target, comp1, comp2]);
    const cmp = opps.find(o => o.key === "comparison-seo")!;
    expect(cmp).toBeDefined();
    expect(cmp.confidence).toBe("high");
    expect(cmp.evidenceRefs).toEqual(expect.arrayContaining(["A3", "B3", "C3"]));
    expect(cmp.whyItExists).toContain("All 2 competitors use this");
  });

  it("never turns an unchecked target area into a gap", () => {
    const target = profileOf(company("t.com", "target", "A", { seo: false }));
    const comp = profileOf(company("c.com", "competitor", "B", { comparison: 30 }));
    expect(opportunities([target, comp]).find(o => o.key === "comparison-seo")).toBeUndefined();
  });

  it("caps confidence at medium with a single comparable competitor", () => {
    const target = profileOf(company("t.com", "target", "A"));
    const comp = profileOf(company("c.com", "competitor", "B", { comparison: 30 }));
    expect(opportunities([target, comp]).find(o => o.key === "comparison-seo")?.confidence).toBe("medium");
  });

  it("skips plays the target already runs", () => {
    const target = profileOf(company("t.com", "target", "A", { comparison: 40 }));
    const comp = profileOf(company("c.com", "competitor", "B", { comparison: 30 }));
    expect(opportunities([target, comp]).find(o => o.key === "comparison-seo")).toBeUndefined();
  });
});

describe("comparison", () => {
  it("finds shared strategies and differentiators", () => {
    const a = profileOf(company("a.com", "target", "A", { integrations: 80 }));
    const b = profileOf(company("b.com", "competitor", "B", { integrations: 60 }));
    const c = profileOf(company("c.com", "competitor", "C"));
    const cmp = compare([a, b, c]);
    expect(cmp.matrix.find(r => r.category === "partnerships")!.cells.map(x => x.signal)).toEqual(["strong", "strong", "none"]);
    expect(cmp.pricingPattern).toContain("charge per seat");
  });
});

describe("changes", () => {
  it("reports positioning and pricing changes against the previous snapshot", () => {
    const now = company("a.com", "target", "A", { h1: "AI for teams", freePlan: false, prices: ["$12/mo"] });
    const before = company("a.com", "target", "A", { h1: "Issue tracking", freePlan: true, prices: ["$0", "$10/mo"] });
    now.previous = { capturedAt: "2026-10-01T00:00:00Z", evidence: before.evidence, scorecard: before.scorecard };
    const list = changes(now);
    expect(list.map(c => c.title)).toEqual(expect.arrayContaining(["Homepage positioning changed", "Pricing changed"]));
    expect(list.find(c => c.title === "Homepage positioning changed")).toMatchObject({ before: "Issue tracking", after: "AI for teams", material: true });
  });
});

describe("AI validation", () => {
  const valid = new Set(["A1", "A2", "B1"]);
  const base = { domain: "a.com", category: "seo", kind: "inferred", title: "t", explanation: "e", whyItMatters: "w", confidence: "high", limitations: "" };
  const opp = { title: "o", whyItExists: "w", marketPattern: "m", potential: "high", confidence: "medium", effort: "low", experiment: { title: "x", goal: "g", hypothesis: "h", tasks: ["a", "b"], metrics: ["m"], durationDays: 30 }, assumptions: [] };

  it("drops claims citing ids that don't exist and keeps valid ones", () => {
    const out = validateAi(
      {
        insights: [
          { ...base, evidenceRefs: ["A1", "a2"] },
          { ...base, title: "invented", evidenceRefs: ["Z9", "Z10"] },
          { ...base, title: "mostly invented", evidenceRefs: ["A1", "Z1", "Z2"] },
        ],
        opportunities: [{ ...opp, evidenceRefs: ["B1"] }, { ...opp, title: "bad", evidenceRefs: ["Q1"] }],
        summary: "s",
      },
      valid,
      new Set(["a.com"]),
      "test",
    );
    expect(out.insights.map(i => i.title)).toEqual(["t"]);
    expect(out.insights[0]!.evidenceRefs).toEqual(["A1", "A2"]);
    expect(out.opportunities.map(o => o.title)).toEqual(["o"]);
    expect(out.dropped).toBe(3);
  });

  it("rejects output that doesn't match the schema", () => {
    expect(() => validateAi({ insights: [{ ...base, evidenceRefs: [] }], opportunities: [], summary: "" }, valid, new Set(), "t")).toThrow();
  });
});

describe("analyze", () => {
  it("keeps the deterministic result when the AI provider fails", async () => {
    const failing = { id: "anthropic" as const, label: "Broken", complete: async () => Promise.reject(new Error("rate limited")) };
    const a = await analyze([company("t.com", "target", "A"), company("c.com", "competitor", "B", { comparison: 30 })], { provider: failing });
    expect(a.generatedBy).toBe("rules");
    expect(a.aiError).toBe("rate limited");
    expect(a.opportunities.length).toBeGreaterThan(0);
  });

  it("merges AI insights ahead of rule insights", async () => {
    const reply = {
      insights: [{ domain: "t.com", category: "positioning", kind: "inferred", title: "AI says positioning shifted", explanation: "e", whyItMatters: "w", confidence: "medium", evidenceRefs: ["A1"], limitations: "" }],
      opportunities: [],
      summary: "Market summary",
    };
    const provider = { id: "openai" as const, label: "Fake", complete: async () => ({ text: JSON.stringify(reply), model: "fake-1" }) };
    const a = await analyze([company("t.com", "target", "A", { freePlan: true })], { provider });
    expect(a.generatedBy).toBe("openai:fake-1");
    expect(a.insights[0]!.title).toBe("AI says positioning shifted");
    expect(a.summary).toBe("Market summary");
  });
});
