// Analysis entry point: deterministic profile, comparison, insights, opportunities and changes,
// then optional AI refinement. AI failure never fails the run: the deterministic result stands.
import type { Provider } from "../ai/providers.js";
import { aiAnalysis } from "./ai.js";
import { changes as changesOf, compare, opportunities as opportunitiesOf } from "./compare.js";
import { insightsFor, profileOf } from "./profile.js";
import type { Analysis, CompanyInput, Insight, Limitation, Opportunity } from "./types.js";

export interface AnalyzeOptions {
  provider?: Provider | null;
  signal?: AbortSignal;
  onStatus?: (msg: string) => void;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** AI items first, then rule items whose titles the AI didn't already cover. */
function merge<T extends { title: string; rank: number }>(ai: T[], rules: T[], max: number): T[] {
  const seen = new Set(ai.map(x => norm(x.title)));
  return [...ai, ...rules.filter(x => !seen.has(norm(x.title)))].slice(0, max);
}

export async function analyze(inputs: CompanyInput[], opts: AnalyzeOptions = {}): Promise<Analysis> {
  const profiles = inputs.map(profileOf);
  const comparison = compare(profiles);
  const ruleInsights = profiles.flatMap((p, i) => insightsFor(inputs[i]!, p)).sort((a, b) => (a.domain === b.domain ? b.rank - a.rank : roleRank(a, inputs) - roleRank(b, inputs) || b.rank - a.rank));
  const ruleOpps = opportunitiesOf(profiles);
  const changes = inputs.flatMap(changesOf);

  let insights: Insight[] = ruleInsights;
  let opportunities: Opportunity[] = ruleOpps;
  let generatedBy = "rules";
  let aiError: string | undefined;
  let summary: string | undefined;

  if (opts.provider) {
    try {
      opts.onStatus?.(`Asking ${opts.provider.label} for deeper analysis`);
      const ai = await aiAnalysis(opts.provider, inputs, profiles, comparison, { insights: ruleInsights, opportunities: ruleOpps }, opts);
      insights = merge(ai.insights, ruleInsights, 20);
      opportunities = merge(ai.opportunities, ruleOpps, 10);
      summary = ai.summary;
      generatedBy = `${opts.provider.id}:${ai.model}`;
      if (ai.dropped) opts.onStatus?.(`Dropped ${ai.dropped} AI claims without valid evidence`);
    } catch (err) {
      if (opts.signal?.aborted) throw err;
      aiError = err instanceof Error ? err.message : String(err);
      opts.onStatus?.(`AI analysis failed, using rule-based results: ${aiError}`);
    }
  }

  const limitations: Limitation[] = inputs.flatMap(c => [
    ...c.areas.filter(a => a.state !== "ok").map(a => ({ domain: c.domain, brand: c.brand, area: a.area, reason: a.reason ?? (a.state === "error" ? "Could not be retrieved" : "Not checked") })),
    ...dedupeUnknowns(c),
  ]);

  return {
    version: 1,
    generatedBy,
    aiError,
    summary,
    companies: profiles,
    comparison,
    insights,
    opportunities,
    changes,
    hasPrevious: inputs.some(c => c.previous),
    limitations,
    coverage: {
      areasTotal: inputs.reduce((n, c) => n + c.areas.length, 0),
      areasCompleted: inputs.reduce((n, c) => n + c.areas.filter(a => a.state === "ok").length, 0),
      sourcesChecked: inputs.reduce((n, c) => n + c.evidence.length, 0),
    },
  };
}

const roleRank = (i: Insight, inputs: CompanyInput[]) => (inputs.find(c => c.domain === i.domain)?.role === "target" ? 0 : 1);

function dedupeUnknowns(c: CompanyInput): Limitation[] {
  const seen = new Set<string>();
  const out: Limitation[] = [];
  for (const u of c.unknowns) {
    const key = `${u.channel}|${u.reason}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ domain: c.domain, brand: c.brand, area: u.channel, reason: u.reason, manualCheck: u.manualCheck ?? undefined });
  }
  return out;
}

export { profileOf, insightsFor } from "./profile.js";
export { compare, opportunities, changes } from "./compare.js";
export { validateAi, AI_SCHEMA, buildPrompt } from "./ai.js";
export type * from "./types.js";
