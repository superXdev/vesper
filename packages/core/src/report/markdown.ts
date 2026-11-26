// Markdown report (spec §29). "brief" is the short version; "detailed" adds comparison, evidence and limitations.
import type { Analysis } from "../analyze/types.js";
import type { EvidenceItem } from "../dto.js";

const cite = (refs: string[]) => (refs.length ? ` [${refs.join(", ")}]` : "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function renderMarkdown(a: Analysis, opts: { detail?: "brief" | "detailed"; evidence?: EvidenceItem[]; generatedAt?: string } = {}): string {
  const detailed = opts.detail === "detailed";
  const target = a.companies.find(c => c.role === "target") ?? a.companies[0]!;
  const competitors = a.companies.filter(c => c.role === "competitor");
  const L: string[] = [];
  const h = (t: string) => L.push("", `## ${t}`, "");

  L.push(`# ${target.brand}: marketing intelligence report`, "");
  L.push(`${opts.generatedAt ? `Generated ${opts.generatedAt.slice(0, 10)}. ` : ""}Analysis by ${a.generatedBy === "rules" ? "rule-based engine" : a.generatedBy}. ${a.coverage.areasCompleted} of ${a.coverage.areasTotal} research areas completed, ${a.coverage.sourcesChecked} evidence items.`);
  if (competitors.length) L.push("", `Compared with: ${competitors.map(c => c.brand).join(", ")}.`);

  h("Executive summary");
  if (a.summary) L.push(a.summary, "");
  for (const i of a.insights.filter(i => !i.domain || i.domain === target.domain).slice(0, 3)) L.push(`- ${i.title}${cite(i.evidenceRefs)}`);
  if (a.opportunities[0]) L.push(`- Top opportunity: ${a.opportunities[0].title} (${a.opportunities[0].potential} potential, ${a.opportunities[0].confidence} confidence)`);

  h("Company snapshot");
  if (target.whatTheyDo) L.push(`${target.whatTheyDo.text}${cite(target.whatTheyDo.evidenceRefs)}`, "");
  if (target.tags.length) L.push(`Tags: ${target.tags.join(" · ")}`, "");
  L.push(`Pricing: ${target.pricing.model}${cite(target.pricing.evidenceRefs)}`);

  h("How they grow");
  L.push("| Channel | Signal | What we saw |", "|---|---|---|");
  for (const c of target.categories) L.push(`| ${c.label} | ${c.coverage === "not_checked" ? "Not checked" : cap(c.signal)} | ${c.summary.replace(/\|/g, "/")}${cite(c.evidenceRefs)} |`);

  h("Key strategies");
  if (target.strategy.pillars.length) target.strategy.pillars.forEach((p, n) => L.push(`${n + 1}. ${p.text}${cite(p.evidenceRefs)}`));
  else L.push("Not enough public evidence to describe a strategy.");
  if (target.strategy.weakness) L.push("", `Potential weakness: ${target.strategy.weakness.text}.`);

  h("What changed");
  if (!a.hasPrevious) L.push("This is the first research run, so there is no earlier snapshot to compare with. Refresh later to see changes.");
  else if (!a.changes.length) L.push("No material changes since the previous run.");
  else for (const c of a.changes.filter(c => c.material || detailed)) L.push(`- **${c.brand}: ${c.title}.** ${c.whyItMatters}${c.before ? ` (${c.before} → ${c.after})` : ""}${cite(c.evidenceRefs)}`);
  if (target.timeline.length > 1 && detailed) {
    L.push("", "Positioning history:", "");
    for (const t of target.timeline) L.push(`- ${t.date}: ${t.title}${t.detail ? `: ${t.detail}` : ""}`);
  }

  if (competitors.length) {
    h("Competitor comparison");
    L.push(`| Channel | ${a.comparison.companies.map(c => c.brand).join(" | ")} |`, `|---|${a.comparison.companies.map(() => "---").join("|")}|`);
    for (const row of a.comparison.matrix) L.push(`| ${row.label} | ${row.cells.map(c => (c.signal === "unknown" ? "?" : cap(c.signal))).join(" | ")} |`);
    if (a.comparison.pricingPattern) L.push("", `Pricing pattern: ${a.comparison.pricingPattern}`);
    if (a.comparison.shared.length) L.push("", "Shared strategies:", ...a.comparison.shared.map(f => `- ${f.title}${cite(f.evidenceRefs)}`));
    if (a.comparison.differentiators.length) L.push("", "Differentiators:", ...a.comparison.differentiators.map(f => `- ${f.title}${detailed ? `: ${f.detail}` : ""}${cite(f.evidenceRefs)}`));
    if (a.comparison.outliers.length) L.push("", "Outliers:", ...a.comparison.outliers.map(f => `- ${f.title}${cite(f.evidenceRefs)}`));

    h("Market gaps");
    if (a.comparison.gaps.length) for (const g of a.comparison.gaps) L.push(`- ${g.title}: ${g.detail}`);
    else L.push("No category is weak across every company checked.");
  }

  h("Top opportunities");
  if (!a.opportunities.length) L.push("No evidence-backed opportunities found. Adding competitors usually surfaces more.");
  a.opportunities.slice(0, detailed ? 10 : 3).forEach((o, n) => {
    L.push(`### ${n + 1}. ${o.title}`, "", `${o.whyItExists}${cite(o.evidenceRefs)}`, "", `Potential: ${cap(o.potential)} · Confidence: ${cap(o.confidence)} · Effort: ${cap(o.effort)}`, "");
    if (detailed && o.assumptions.length) L.push("Assumptions:", ...o.assumptions.map(x => `- ${x}`), "");
  });

  h("Recommended experiments");
  a.opportunities.slice(0, 3).forEach(o => {
    const e = o.suggestedExperiment;
    L.push(`### ${e.title}`, "", `Goal: ${e.goal}`, "", `Hypothesis: ${e.hypothesis}`, "", ...e.tasks.map(t => `- [ ] ${t}`), "", `Measure: ${e.metrics.join(", ")}. Duration: ${e.durationDays} days.`, "");
  });

  h("Risks and unknowns");
  L.push("Missing data is listed as unknown. It never counts as evidence that a company doesn't use a channel.", "");
  const lim = a.limitations.filter(l => detailed || l.domain === target.domain);
  const seen = new Set<string>();
  for (const l of lim) {
    const k = `${l.brand}|${l.reason}`;
    if (seen.has(k)) continue;
    seen.add(k);
    L.push(`- ${l.brand}, ${l.area}: ${l.reason}${l.manualCheck ? ` (check by hand: <${l.manualCheck}>)` : ""}`);
    if (!detailed && seen.size >= 8) break;
  }
  if (a.aiError) L.push(`- AI analysis failed (${a.aiError}); this report uses rule-based analysis only.`);

  if (detailed && opts.evidence?.length) {
    h("Evidence");
    L.push("| Ref | Company | Source | Finding | Captured |", "|---|---|---|---|---|");
    for (const e of opts.evidence) L.push(`| ${e.ref} | ${e.brand} | ${e.method}${e.url ? ` ([link](${e.url}))` : ""} | ${e.title.replace(/\|/g, "/")} | ${e.observedAt.slice(0, 10)} |`);
  }

  L.push("", "---", "", "_Based on public information. Not estimates of traffic, revenue or ad spend._");
  return L.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}
