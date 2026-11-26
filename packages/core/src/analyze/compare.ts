// Deterministic market comparison, opportunities and change detection.
// Opportunities come from patterns across companies: what competitors do that the target doesn't,
// and what nobody owns. Wording stays in potential/hypothesis language (spec §17).
import { CATEGORY_LABELS } from "./profile.js";
import type { Category, Change, Comparison, CompanyInput, CompanyProfile, ExperimentPlan, Finding, Level, Opportunity } from "./types.js";

const uniq = <T>(xs: (T | undefined | null)[]): T[] => [...new Set(xs.filter((x): x is T => x != null))];
const names = (ps: CompanyProfile[]) => ps.map(p => p.brand).join(", ");
const known = (p: CompanyProfile, c: Category) => p.categories.find(x => x.category === c)!;

export function compare(profiles: CompanyProfile[]): Comparison {
  const cats = Object.keys(CATEGORY_LABELS) as Category[];
  const matrix = cats.map(category => ({
    category,
    label: CATEGORY_LABELS[category],
    cells: profiles.map(p => {
      const s = known(p, category);
      return { domain: p.domain, signal: s.signal, strength: s.strength };
    }),
  }));

  const shared: Finding[] = [];
  const differentiators: Finding[] = [];
  const gaps: Finding[] = [];
  const outliers: Finding[] = [];

  if (profiles.length >= 2) {
    for (const category of cats) {
      const rows = profiles.map(p => ({ p, s: known(p, category) }));
      const checked = rows.filter(r => r.s.coverage !== "not_checked");
      if (checked.length < 2) continue;
      const strong = checked.filter(r => r.s.strength >= 2);
      const refs = uniq(strong.flatMap(r => r.s.evidenceRefs)).slice(0, 8);
      const label = CATEGORY_LABELS[category];
      if (strong.length === checked.length && checked.length >= 2)
        shared.push({ title: `Everyone invests in ${label.toLowerCase()}`, detail: `All ${checked.length} companies show moderate or strong ${label.toLowerCase()} signals.`, evidenceRefs: refs });
      else if (strong.length >= 1 && strong.length <= Math.max(1, Math.floor(checked.length / 2)))
        differentiators.push({ title: `${label}: ${names(strong.map(r => r.p))}`, detail: `${strong.map(r => `${r.p.brand} (${r.s.summary})`).join("; ")}. The others show weak or no signals.`, evidenceRefs: refs });
      else if (strong.length === 0 && checked.every(r => r.s.coverage === "no_result" || r.s.strength <= 1))
        gaps.push({ title: `Nobody owns ${label.toLowerCase()}`, detail: `None of the ${checked.length} companies show more than weak ${label.toLowerCase()} signals.`, evidenceRefs: uniq(checked.flatMap(r => r.s.evidenceRefs)).slice(0, 8) });
    }
    // Outliers: one company far ahead on a category where the median is weak.
    for (const category of cats) {
      const rows = profiles.map(p => ({ p, s: known(p, category) })).filter(r => r.s.coverage !== "not_checked");
      if (rows.length < 3) continue;
      const sorted = [...rows].sort((a, b) => b.s.strength - a.s.strength);
      const median = sorted[Math.floor(sorted.length / 2)]!.s.strength;
      const top = sorted[0]!;
      if (top.s.strength === 3 && median <= 1)
        outliers.push({ title: `${top.p.brand} is an outlier on ${CATEGORY_LABELS[category].toLowerCase()}`, detail: top.s.summary, evidenceRefs: top.s.evidenceRefs });
    }
  }

  const pricing = profiles.map(p => ({ domain: p.domain, brand: p.brand, model: p.pricing.model }));
  const priced = profiles.filter(p => p.pricing.model !== "Unknown");
  let pricingPattern: string | undefined;
  if (priced.length >= 2) {
    const free = priced.filter(p => p.pricing.freePlan).length;
    const seat = priced.filter(p => p.pricing.perSeat).length;
    const usage = priced.filter(p => p.pricing.usageBased).length;
    const sales = priced.filter(p => p.pricing.salesAssisted).length;
    pricingPattern = [
      `${free} of ${priced.length} offer a free plan`,
      seat && `${seat} charge per seat`,
      usage && `${usage} use usage-based pricing`,
      sales && `${sales} have a sales-assisted tier`,
    ].filter(Boolean).join(", ") + ".";
  }

  return { companies: profiles.map(p => ({ domain: p.domain, brand: p.brand, role: p.role })), matrix, shared, differentiators, gaps, outliers, pricing, pricingPattern };
}

// ---- Opportunities -------------------------------------------------------------

interface Play {
  key: string;
  title: (t: string) => string;
  /** Does a company use this play? Returns evidence refs when it does. */
  uses: (p: CompanyProfile) => string[] | null;
  /** Is it observable for this company at all (not "not checked")? */
  checkable: (p: CompanyProfile) => boolean;
  why: string;
  effort: Level;
  experiment: (t: string, leaders: string) => ExperimentPlan;
  assumptions: string[];
}

const PLAYS: Play[] = [
  {
    key: "comparison-seo",
    title: () => "Comparison and alternatives pages",
    uses: p => (p.seo.comparisonPages >= 5 ? p.seo.evidenceRefs.slice(0, 1) : null),
    checkable: p => p.seo.observed,
    why: "Comparison pages reach buyers who are already choosing between tools.",
    effort: "medium",
    experiment: (t, leaders) => ({
      title: `Publish 5 comparison pages for ${t}`,
      goal: "Capture high-intent search traffic from buyers evaluating alternatives",
      hypothesis: `Comparison pages appear at ${leaders}, which suggests buyers in this market search for comparisons. Focused "${t} vs X" pages may bring qualified visitors.`,
      tasks: ["List the 5 competitors buyers compare you with most", "Write one page per competitor around your real differentiators", "Add a comparison table and a clear signup CTA", "Publish and submit to Search Console", "Track impressions and signups per page"],
      metrics: ["Organic impressions", "Qualified visits", "Signup or demo conversion from these pages"],
      durationDays: 30,
    }),
    assumptions: ["Competitors' page counts reflect deliberate investment", "Your audience searches for comparisons before buying"],
  },
  {
    key: "integration-pages",
    title: () => "Integration landing pages",
    uses: p => (p.seo.integrationPages >= 10 ? p.seo.evidenceRefs.slice(0, 1) : null),
    checkable: p => p.seo.observed,
    why: "One page per integration ranks for \"<tool> + <tool>\" searches and shows ecosystem depth.",
    effort: "medium",
    experiment: (t, leaders) => ({
      title: `Launch an integrations directory for ${t}`,
      goal: "Win searches that pair your product with tools buyers already use",
      hypothesis: `Integration pages at scale appear at ${leaders}, which suggests buyers in this market search for tool pairings.`,
      tasks: ["List your 10 most-used integrations", "Create one templated page per integration with use cases", "Link the directory from the homepage and docs", "Track impressions per page"],
      metrics: ["Organic impressions on integration pages", "Signups attributed to integration pages"],
      durationDays: 45,
    }),
    assumptions: ["You have, or can build, the integrations you list", "Integration searches exist for your category"],
  },
  {
    key: "free-entry",
    title: () => "Free plan or trial",
    uses: p => (p.pricing.freePlan || p.pricing.freeTrial ? p.pricing.evidenceRefs : null),
    checkable: p => p.pricing.evidenceRefs.length > 0,
    why: "Free entry lets buyers try before talking to anyone, which shortens evaluation.",
    effort: "high",
    experiment: (t, leaders) => ({
      title: `Test a free trial for ${t}`,
      goal: "Increase self-serve signups without lowering paid conversion",
      hypothesis: `Free entry appears at ${leaders}. A time-limited trial may raise signups enough to offset any drop in direct purchases.`,
      tasks: ["Pick a trial length and limits", "Add a trial CTA on pricing and homepage", "Set up onboarding emails for trial users", "Compare trial-to-paid with the current funnel"],
      metrics: ["Signups", "Trial-to-paid conversion", "Revenue per visitor"],
      durationDays: 60,
    }),
    assumptions: ["Your product shows value within the trial window", "Support can handle more self-serve users"],
  },
  {
    key: "programmatic-seo",
    title: () => "Templated long-tail pages",
    uses: p => (p.seo.programmaticFamilies.length ? p.seo.evidenceRefs.slice(0, 1) : null),
    checkable: p => p.seo.observed,
    why: "Templates, use-case and glossary pages cover long-tail searches at low cost per page.",
    effort: "high",
    experiment: (t, leaders) => ({
      title: `Pilot one templated page family for ${t}`,
      goal: "Test whether long-tail pages bring incremental organic visitors",
      hypothesis: `Templated page families appear at ${leaders}. A 20-page pilot will show whether the pattern works for you before scaling.`,
      tasks: ["Choose one family (use cases, templates or glossary)", "Build a page template with real, non-thin content", "Publish 20 pages", "Measure indexing rate and impressions after 4 weeks"],
      metrics: ["Pages indexed", "Organic impressions", "Visits per page"],
      durationDays: 45,
    }),
    assumptions: ["Pages add genuine value (thin pages can hurt SEO)", "There is search demand for the chosen family"],
  },
  {
    key: "content-cadence",
    title: () => "Regular content publishing",
    uses: p => (p.seo.contentUpdates90d >= 6 ? p.seo.evidenceRefs.slice(0, 1) : null),
    checkable: p => p.seo.observed,
    why: "A steady publishing rhythm builds topical authority and gives social channels something to share.",
    effort: "medium",
    experiment: (t, leaders) => ({
      title: `Publish 2 posts a week for ${t} for 6 weeks`,
      goal: "Build a content baseline and learn which topics attract the right readers",
      hypothesis: `Steady publishing appears at ${leaders}. A consistent cadence on buyer problems may grow organic and social reach.`,
      tasks: ["Pick 3 topics your buyers search for", "Draft a 6-week calendar", "Publish and share each post on one social channel", "Review which topics bring signups"],
      metrics: ["Organic visits to posts", "Newsletter or signup conversions from posts"],
      durationDays: 42,
    }),
    assumptions: ["You can sustain the cadence", "Topics match buyer intent, not only awareness"],
  },
  {
    key: "sales-path",
    title: () => "Sales-assisted path for larger buyers",
    uses: p => (p.pricing.salesAssisted ? p.pricing.evidenceRefs : null),
    checkable: p => p.pricing.evidenceRefs.length > 0,
    why: "Larger buyers often need a demo, security review or custom terms before they commit.",
    effort: "medium",
    experiment: (t, leaders) => ({
      title: `Add a "Talk to sales" path for ${t}`,
      goal: "Capture larger accounts that won't buy self-serve",
      hypothesis: `A sales path appears at ${leaders}. Adding one may surface enterprise demand that currently leaves.`,
      tasks: ["Add an enterprise tier or contact-sales CTA on pricing", "Create a short demo booking form", "Define a response-time target", "Track qualified demos per week"],
      metrics: ["Demo requests", "Qualified pipeline", "Average deal size"],
      durationDays: 30,
    }),
    assumptions: ["There is demand from larger teams", "Someone can run demos"],
  },
  {
    key: "ai-search",
    title: () => "AI-search readiness (llms.txt)",
    uses: p => (p.seo.llmsTxt ? p.seo.evidenceRefs.slice(-1) : null),
    checkable: p => p.seo.observed,
    why: "Assistants like ChatGPT and Claude increasingly answer buying questions; llms.txt helps them describe you accurately.",
    effort: "low",
    experiment: t => ({
      title: `Publish llms.txt and an AI-friendly product summary for ${t}`,
      goal: "Improve how AI assistants describe and recommend your product",
      hypothesis: "A clear machine-readable summary increases accurate mentions in AI answers.",
      tasks: ["Write llms.txt with product, pricing and docs links", "Check robots.txt allows AI search crawlers you want", "Ask 3 assistants about your category before and after"],
      metrics: ["Mentions in AI answers for 10 category questions"],
      durationDays: 30,
    }),
    assumptions: ["AI assistants read llms.txt or similar signals"],
  },
];

const levelUp = (n: number, total: number): Level => (n / Math.max(1, total) >= 0.75 ? "high" : n / Math.max(1, total) >= 0.5 ? "medium" : "low");

/** "Your competitor uses this", "All 3 competitors use this", "2 of 4 competitors use this". */
const usage = (n: number, of: number) => (of === 1 ? "Your competitor uses this" : n === of ? `All ${of} competitors use this` : `${n} of ${of} competitors use this`);

const ORDER: Level[] = ["low", "medium", "high"];
const cap = (l: Level, max: Level): Level => (ORDER.indexOf(l) > ORDER.indexOf(max) ? max : l);

export function opportunities(profiles: CompanyProfile[]): Opportunity[] {
  const target = profiles.find(p => p.role === "target");
  const competitors = profiles.filter(p => p.role === "competitor");
  if (!target) return [];
  const out: Opportunity[] = [];

  for (const play of PLAYS) {
    const targetUses = play.uses(target);
    if (targetUses || !play.checkable(target)) continue; // already doing it, or we couldn't check (never treat unknown as a gap)
    const checked = competitors.filter(play.checkable);
    const leaders = checked.map(p => ({ p, refs: play.uses(p) })).filter((x): x is { p: CompanyProfile; refs: string[] } => Boolean(x.refs));
    if (competitors.length && !leaders.length) continue;
    const solo = !competitors.length;
    // Without competitors we only suggest high-leverage plays, with lower confidence.
    if (solo && !["comparison-seo", "free-entry", "integration-pages"].includes(play.key)) continue;
    const leaderNames = leaders.length ? leaders.map(l => l.p.brand).join(", ") : "many companies in software";
    out.push({
      key: play.key,
      title: play.title(target.brand),
      whyItExists: solo
        ? `${target.brand} shows no ${play.title(target.brand).toLowerCase()}. ${play.why}`
        : `${usage(leaders.length, checked.length)} and ${target.brand} doesn't. ${play.why}`,
      marketPattern: solo ? "No competitors added: based on common SaaS patterns" : `${leaderNames} ${leaders.length === 1 ? "does" : "do"} this`,
      potential: solo ? "medium" : levelUp(leaders.length, checked.length) === "low" ? "medium" : "high",
      // One comparable competitor is a weak pattern: never report high confidence from a single data point.
      confidence: solo ? "low" : checked.length < 2 ? cap(levelUp(leaders.length, checked.length), "medium") : levelUp(leaders.length, checked.length),
      effort: play.effort,
      suggestedExperiment: play.experiment(target.brand, leaderNames),
      assumptions: play.assumptions,
      evidenceRefs: uniq([...target.seo.evidenceRefs.slice(0, 1), ...target.pricing.evidenceRefs.slice(0, 1), ...leaders.flatMap(l => l.refs)]),
      rank: (solo ? 20 : 50 + Math.round((leaders.length / Math.max(1, checked.length)) * 40)) - (play.effort === "high" ? 5 : 0),
      generatedBy: "rules",
    });
  }

  // Market gaps that no competitor owns become positioning opportunities.
  if (competitors.length) {
    for (const cat of ["community", "content", "social"] as Category[]) {
      const rows = profiles.map(p => known(p, cat)).filter(s => s.coverage !== "not_checked");
      if (rows.length < 2 || rows.some(s => s.strength >= 2)) continue;
      const label = CATEGORY_LABELS[cat].toLowerCase();
      out.push({
        key: `gap-${cat}`,
        title: `Own ${label} in this market`,
        whyItExists: `None of the ${rows.length} companies checked show more than weak ${label} signals.`,
        marketPattern: `Open across ${profiles.map(p => p.brand).join(", ")}`,
        potential: "medium",
        confidence: rows.length >= 3 ? "medium" : "low",
        effort: "medium",
        suggestedExperiment: {
          title: `Run a 6-week ${label} pilot for ${target.brand}`,
          goal: `Test whether ${label} can become a channel nobody else in the market owns`,
          hypothesis: `Because competitors are quiet on ${label}, consistent effort there faces less competition for attention.`,
          tasks: [`Pick one ${label} channel your buyers use`, "Commit to a weekly cadence for 6 weeks", "Track engaged followers and inbound signups", "Decide to scale or stop at week 6"],
          metrics: ["Engaged audience growth", "Signups or demos attributed to the channel"],
          durationDays: 42,
        },
        assumptions: ["Public signals reflect real activity", "Your buyers are reachable through this channel"],
        evidenceRefs: uniq(rows.flatMap(s => s.evidenceRefs)).slice(0, 8),
        rank: 40,
        generatedBy: "rules",
      });
    }
  }

  return out.filter(o => o.evidenceRefs.length).sort((a, b) => b.rank - a.rank).slice(0, 8);
}

// ---- Changes since the previous snapshot -------------------------------------------

const homeOf = (ev: CompanyInput["evidence"]) => ev.find(e => e.source === "website" && e.title.startsWith("Homepage positioning"));
const smOf = (ev: CompanyInput["evidence"]) => ev.find(e => e.source === "seo" && e.title.startsWith("Sitemap"));
const moneyOf = (ev: CompanyInput["evidence"]) => ev.find(e => e.source === "website" && e.title.startsWith("Monetization"));

export function changes(c: CompanyInput): Change[] {
  const prev = c.previous;
  if (!prev) return [];
  const out: Change[] = [];
  const push = (x: Omit<Change, "domain" | "brand">) => out.push({ domain: c.domain, brand: c.brand, ...x });

  const ha = homeOf(prev.evidence);
  const hb = homeOf(c.evidence);
  const pitch = (e?: { data: unknown }) => String(((e?.data as any)?.h1?.[0] ?? (e?.data as any)?.title ?? "")).trim();
  if (ha && hb && pitch(ha) && pitch(hb) && pitch(ha).toLowerCase() !== pitch(hb).toLowerCase())
    push({ title: "Homepage positioning changed", whyItMatters: "A new headline usually signals a new target audience or a new primary message.", direction: "changed", material: true, before: pitch(ha), after: pitch(hb), evidenceRefs: [hb.id] });

  const ma = moneyOf(prev.evidence);
  const mb = moneyOf(c.evidence);
  if (ma && mb) {
    const a = ma.data as any;
    const b = mb.data as any;
    const pa = (a.prices ?? []).join(", ");
    const pb = (b.prices ?? []).join(", ");
    if (a.freePlan && !b.freePlan) push({ title: "Free plan no longer visible", whyItMatters: "Removing a free plan can mean a shift toward higher-value customers.", direction: "down", material: true, evidenceRefs: [mb.id] });
    if (!a.freePlan && b.freePlan) push({ title: "Free plan introduced", whyItMatters: "A new free plan suggests a push toward product-led growth.", direction: "up", material: true, evidenceRefs: [mb.id] });
    if (pa !== pb && pb) push({ title: "Pricing changed", whyItMatters: "Price changes affect how they compete on cost and which customers they target.", direction: "changed", material: true, before: pa || "none listed", after: pb, evidenceRefs: [mb.id] });
  }

  const sa = smOf(prev.evidence);
  const sb = smOf(c.evidence);
  if (sa && sb) {
    const na = Number((sa.data as any).totalUrls ?? 0);
    const nb = Number((sb.data as any).totalUrls ?? 0);
    const ca = Number((sa.data as any).patterns?.comparison ?? 0);
    const cb = Number((sb.data as any).patterns?.comparison ?? 0);
    if (cb - ca >= 3) push({ title: `${cb - ca} new comparison pages`, whyItMatters: "More comparison pages means they are investing in buyers who are evaluating alternatives.", direction: "up", material: true, before: String(ca), after: String(cb), evidenceRefs: [sb.id] });
    const delta = nb - na;
    if (na && Math.abs(delta) >= Math.max(10, na * 0.1)) push({ title: `${delta > 0 ? `${delta} new` : `${-delta} fewer`} indexed pages`, whyItMatters: delta > 0 ? "A large page expansion often means a new SEO or content push." : "A large page drop can mean a site restructure or pruning.", direction: delta > 0 ? "up" : "down", material: Math.abs(delta) >= Math.max(25, na * 0.2), before: String(na), after: String(nb), evidenceRefs: [sb.id] });
  }

  const card = (s: CompanyInput["scorecard"]) => new Map(s.map(r => [r.channel, r]));
  const pa = card(prev.scorecard);
  for (const r of c.scorecard) {
    const before = pa.get(r.channel);
    if (!before || before.status === "unknown" || r.status === "unknown") continue;
    if (before.strength === r.strength) continue;
    const up = r.strength > before.strength;
    push({ title: `${r.channel.replace(/_/g, " ")} ${up ? "picked up" : "slowed down"}`, whyItMatters: up ? "Increased activity on a channel suggests new investment there." : "Reduced activity can mean a channel stopped paying back.", direction: up ? "up" : "down", material: Math.abs(r.strength - before.strength) >= 2, before: `${before.status} ${before.strength}/3`, after: `${r.status} ${r.strength}/3`, evidenceRefs: r.evidence });
  }
  return out;
}
