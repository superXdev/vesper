// Plain-text views for the terminal. Same data and wording as the web app.
import type { Analysis, CompanyProfile, Opportunity, ResearchSummary, RunDetail } from "@vesper/core/types";

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code: string) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
export const bold = wrap("1");
export const dim = wrap("2");
const violet = wrap("35");
const green = wrap("32");
const yellow = wrap("33");
const red = wrap("31");

const refs = (r: string[]) => (r.length ? dim(` [${r.slice(0, 6).join(", ")}]`) : "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const level = (l: string) => (l === "high" ? green(cap(l)) : l === "medium" ? yellow(cap(l)) : cap(l));

export function bar(signal: string, strength: number): string {
  if (signal === "unknown") return dim("? ? ?  Not checked");
  const filled = "■".repeat(strength) + "□".repeat(3 - strength);
  return `${violet(filled)}  ${signal === "none" ? "No result" : cap(signal)}`;
}

export function progressLine(run: RunDetail): string {
  const areas = run.progress.flatMap(p => p.areas);
  const done = areas.filter(a => a.status !== "pending" && a.status !== "running").length;
  const phase = run.status === "analyzing" ? "Finding insights and opportunities" : run.status === "queued" ? "Queued" : "Researching";
  return `${phase}: ${done}/${areas.length} areas, ${run.sourcesChecked} evidence items`;
}

function header(a: Analysis, run: RunDetail, target: CompanyProfile): string[] {
  const out = [bold(`${target.brand}`) + dim(`  ${target.domain}`)];
  if (target.whatTheyDo) out.push(target.whatTheyDo.text + refs(target.whatTheyDo.evidenceRefs));
  const tags = [...target.tags, target.pricing.model !== "Unknown" ? target.pricing.model : ""].filter(Boolean);
  if (tags.length) out.push(dim(tags.join(" · ")));
  out.push(dim(`${run.status === "partial" ? "Completed with gaps" : cap(run.status)} ${run.finishedAt?.slice(0, 10) ?? ""} · ${a.coverage.areasCompleted}/${a.coverage.areasTotal} areas · ${a.coverage.sourcesChecked} evidence items · ${a.generatedBy === "rules" ? "rule-based analysis" : a.generatedBy}`));
  return out;
}

export function overview(run: RunDetail): string {
  const a = run.analysis!;
  const t = a.companies.find(c => c.role === "target")!;
  const out = header(a, run, t);
  if (a.summary) out.push("", a.summary);
  out.push("", bold("How they grow"));
  for (const c of t.categories) out.push(`  ${c.label.padEnd(13)} ${bar(c.signal, c.strength).padEnd(color ? 30 : 20)} ${dim(c.summary)}`);
  out.push("", bold("Top insights"));
  const ins = a.insights.filter(i => !i.domain || i.domain === t.domain).slice(0, 5);
  if (!ins.length) out.push("  Not enough public evidence for confident insights yet.");
  ins.forEach((i, n) => out.push(`  ${n + 1}. ${i.title}${refs(i.evidenceRefs)}`, `     ${dim(`${cap(i.kind === "inferred" ? "interpretation" : i.kind)} · ${cap(i.confidence)} confidence`)}`));
  out.push("", bold("Opportunities"), ...opportunityLines(a.opportunities.slice(0, 3), false));
  out.push("", bold("What changed"), ...changeLines(a, t.domain));
  const gaps = a.coverage.areasTotal - a.coverage.areasCompleted;
  if (gaps) out.push("", dim(`Some data couldn't be retrieved (${gaps} areas). The research is still usable. Missing data is never treated as "not doing it".`));
  if (a.aiError) out.push(yellow(`AI analysis failed (${a.aiError}); results use rule-based analysis.`));
  return out.join("\n");
}

export function opportunityLines(opps: Opportunity[], detailed: boolean): string[] {
  if (!opps.length) return ["  No evidence-backed opportunities. Add 2 to 4 competitors to find market patterns."];
  const out: string[] = [];
  opps.forEach((o, n) => {
    out.push(`  ${n + 1}. ${bold(o.title)}${refs(o.evidenceRefs)}`, `     Potential ${level(o.potential)} · Confidence ${level(o.confidence)} · Effort ${cap(o.effort)}`, `     ${o.whyItExists}`);
    if (detailed) {
      const e = o.suggestedExperiment;
      out.push(`     ${dim("Pattern:")} ${o.marketPattern}`, `     ${dim("Experiment:")} ${e.title} (${e.durationDays} days)`, `     ${dim("Hypothesis:")} ${e.hypothesis}`);
      for (const task of e.tasks) out.push(`       □ ${task}`);
      out.push(`     ${dim("Measure:")} ${e.metrics.join(", ")}`);
      if (o.assumptions.length) out.push(`     ${dim("Assumptions:")} ${o.assumptions.join("; ")}`);
    }
    out.push("");
  });
  return out;
}

export function changeLines(a: Analysis, domain?: string): string[] {
  if (!a.hasPrevious) return ["  First run: nothing to compare yet. Refresh later to see changes."];
  const list = a.changes.filter(c => (!domain || c.domain === domain) && c.material);
  if (!list.length) return ["  No material changes since the previous run."];
  const arrow = (d: string) => (d === "up" ? "↑" : d === "down" ? "↓" : "→");
  return list.map(c => `  ${violet(arrow(c.direction))} ${c.brand}: ${c.title}${c.before ? dim(` (${c.before} → ${c.after})`) : ""}\n    ${dim(c.whyItMatters)}`);
}

export function comparison(run: RunDetail): string {
  const a = run.analysis!;
  const cmp = a.comparison;
  if (cmp.companies.length < 2) return "No competitors in this research. Run: vesper compare <target> <competitor> [...]";
  const w = 14;
  const out = [bold("Market overview"), "", `  ${"".padEnd(w)}${cmp.companies.map(c => c.brand.slice(0, 12).padEnd(w)).join("")}`];
  for (const row of cmp.matrix) out.push(`  ${row.label.padEnd(w)}${row.cells.map(c => (c.signal === "unknown" ? "?" : c.signal === "none" ? "-" : cap(c.signal)).padEnd(w)).join("")}`);
  if (cmp.pricingPattern) out.push("", `${bold("Pricing")}  ${cmp.pricingPattern}`, ...cmp.pricing.map(p => `  ${p.brand}: ${p.model}`));
  for (const [title, list] of [["Shared strategies", cmp.shared], ["Differentiators", cmp.differentiators], ["Market gaps", cmp.gaps], ["Outliers", cmp.outliers]] as const)
    if (list.length) out.push("", bold(title), ...list.map(f => `  - ${f.title}${refs(f.evidenceRefs)}`));
  out.push("", bold("Opportunities"), ...opportunityLines(a.opportunities.slice(0, 5), false));
  return out.join("\n");
}

export function researchList(items: ResearchSummary[]): string {
  if (!items.length) return "No research yet. Start with: vesper research stripe.com";
  return items
    .map(r => {
      const status = r.latestRun?.status ?? "not started";
      const s = status === "completed" ? green(status) : status === "failed" ? red(status) : status === "partial" ? yellow("completed with gaps") : status;
      return `${bold(r.target.domain.padEnd(28))} ${s.padEnd(color ? 30 : 20)} ${dim(`${r.latestRun?.createdAt.slice(0, 10) ?? ""}${r.competitors.length ? ` · vs ${r.competitors.map(c => c.domain).join(", ")}` : ""}${r.target.watched ? " · watched" : ""}`)}`;
    })
    .join("\n");
}
