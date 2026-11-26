// Deterministic company profile: category signals, pricing, SEO structure, strategy pillars,
// timeline and rule-based insights. No LLM. Every statement cites evidence ids.
import type { ChannelScore } from "./scorecard.js";
import type { Category, CategorySignal, CompanyInput, CompanyProfile, Coverage, EvidenceInput, Insight, Level, PricingSummary, SeoSummary, Signal, Statement, TimelineEvent } from "./types.js";

const D = (e: EvidenceInput | undefined): any => (e?.data ?? {}) as any;
const uniq = <T>(xs: (T | undefined | null | false)[]): T[] => [...new Set(xs.filter((x): x is T => x != null && x !== false))];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function finder(evidence: EvidenceInput[]) {
  return {
    find: (source: string, prefix: string) => evidence.find(e => e.source === source && e.title.startsWith(prefix)),
    all: (source: string) => evidence.filter(e => e.source === source),
  };
}

export const CATEGORY_LABELS: Record<Category, string> = {
  seo: "SEO",
  content: "Content",
  product: "Product-led",
  paid: "Paid ads",
  social: "Social",
  community: "Community",
  partnerships: "Partnerships",
  sales: "Sales-led",
};

const PILLAR: Record<Category, string> = {
  seo: "Search-driven discovery",
  content: "Content and education",
  product: "Product-led discovery",
  paid: "Paid acquisition",
  social: "Social and founder audience",
  community: "Community and launches",
  partnerships: "Integration and partner ecosystem",
  sales: "Sales-assisted enterprise motion",
};

const signalOf = (strength: number, known: boolean): Signal => (!known ? "unknown" : strength >= 3 ? "strong" : strength === 2 ? "moderate" : strength === 1 ? "weak" : "none");

export function pricingOf(c: CompanyInput): PricingSummary {
  const { find } = finder(c.evidence);
  const money = find("website", "Monetization");
  const demo = find("website", "Demo / contact-sales");
  const p = D(money);
  const salesAssisted = Boolean(p.contactSales || demo);
  const prices: string[] = p.prices ?? [];
  // Page text is often joined without spaces ("$0per user"), so a $0 price also counts as a free plan.
  const zeroPrice = prices.some(x => /^[$€£]\s?0(?:[.,]00)?(?![.,]?\d)/.test(x));
  const summary: Omit<PricingSummary, "model"> = {
    freePlan: Boolean(p.freePlan) || zeroPrice,
    freeTrial: Boolean(p.freeTrial),
    trialDays: p.trialDays,
    perSeat: Boolean(p.perSeat),
    usageBased: Boolean(p.usageBased),
    salesAssisted,
    prices: prices.slice(0, 6),
    pricingPageFound: Boolean(p.pricingPageFound),
    evidenceRefs: uniq([money?.id, demo?.id]),
  };
  return { model: money ? pricingModel(summary) : "Unknown", ...summary };
}

export function pricingModel(p: Omit<PricingSummary, "model" | "evidenceRefs">): string {
  const base = p.usageBased && p.perSeat ? "Seat + usage-based" : p.usageBased ? "Usage-based" : p.perSeat ? "Seat-based" : p.prices.length ? "Flat-tier" : "No public prices";
  const entry = p.freePlan ? "free plan" : p.freeTrial ? (p.trialDays ? `${p.trialDays}-day trial` : "free trial") : null;
  return [base, entry && `with ${entry}`, p.salesAssisted && "+ sales-assisted tier"].filter(Boolean).join(" ");
}

export function seoOf(c: CompanyInput): SeoSummary {
  const { find } = finder(c.evidence);
  const sm = find("seo", "Sitemap");
  const geo = find("seo", "AI-search stance");
  const s = D(sm);
  const patterns = s.patterns ?? {};
  return {
    observed: Boolean(sm),
    totalUrls: Number(s.totalUrls ?? 0),
    comparisonPages: Number(patterns.comparison ?? 0) + Number(patterns.alternatives ?? 0),
    integrationPages: Number(patterns.integrations ?? 0),
    programmaticFamilies: (s.sections ?? []).filter((x: any) => x.programmatic).map((x: any) => ({ path: x.path, count: x.count, examples: (x.examples ?? []).slice(0, 3) })),
    contentUpdates90d: Number(s.blogPostsLast90d ?? 0),
    locales: s.locales ?? [],
    llmsTxt: Boolean(D(geo).llmsTxt),
    evidenceRefs: uniq([sm?.id, geo?.id]),
  };
}

export function categoriesOf(c: CompanyInput, pricing = pricingOf(c), seo = seoOf(c)): CategorySignal[] {
  const sc = new Map<string, ChannelScore>(c.scorecard.map(s => [s.channel, s]));
  const { find } = finder(c.evidence);
  const home = find("website", "Homepage positioning");
  const keyPages = find("website", "Key pages found");

  const fromChannels = (category: Category, channels: string[], primary: string[]): CategorySignal => {
    const rows = channels.map(ch => sc.get(ch)).filter((r): r is ChannelScore => Boolean(r));
    const best = [...rows].sort((a, b) => b.strength - a.strength)[0];
    const strength = best?.strength ?? 0;
    const known = strength > 0 || primary.every(p => sc.get(p) && sc.get(p)!.status !== "unknown");
    const active = rows.filter(r => r.strength > 0).sort((a, b) => b.strength - a.strength);
    return build(category, strength, known, active.map(r => r.signal).slice(0, 2).join("; ") || (known ? "No meaningful activity observed" : best?.signal || "Not checked"), uniq(rows.flatMap(r => r.evidence)));
  };

  const build = (category: Category, strength: number, known: boolean, summary: string, refs: string[]): CategorySignal => {
    const s = Math.max(0, Math.min(3, strength)) as CategorySignal["strength"];
    const coverage: Coverage = !known ? "not_checked" : s > 0 ? "observed" : "no_result";
    return { category, label: CATEGORY_LABELS[category], signal: signalOf(s, known), strength: s, coverage, summary, evidenceRefs: refs };
  };

  // SEO: sitemap structure (observed site structure, never traffic).
  const seoRow = sc.get("seo");
  const seoCat = build(
    "seo",
    seoRow?.strength ?? 0,
    Boolean(seoRow && seoRow.status !== "unknown"),
    seo.observed ? `${plural(seo.totalUrls, "indexed page")}, ${plural(seo.comparisonPages, "comparison page")}, ${plural(seo.programmaticFamilies.length, "programmatic family", "programmatic families")}` : seoRow?.signal ?? "Not checked",
    uniq([...(seoRow?.evidence ?? []), ...seo.evidenceRefs]),
  );

  // Content: publishing cadence from sitemap lastmod + YouTube.
  const yt = sc.get("organic_youtube");
  const cadence = seo.contentUpdates90d >= 12 ? 3 : seo.contentUpdates90d >= 6 ? 2 : seo.contentUpdates90d >= 1 ? 1 : 0;
  const content = build(
    "content",
    Math.max(cadence, yt?.strength ?? 0),
    seo.observed || Boolean(yt && yt.status !== "unknown"),
    [seo.observed && `${plural(seo.contentUpdates90d, "content update")} in 90 days`, yt && yt.strength > 0 && `YouTube: ${yt.signal}`].filter(Boolean).join("; ") || "Not checked",
    uniq([...seo.evidenceRefs.slice(0, 1), ...(yt?.evidence ?? [])]),
  );

  // Product-led: free entry + signup CTAs + apps.
  const ctas: string[] = D(home).ctas ?? [];
  const signupCta = ctas.some(x => /start (for )?free|get started|sign ?up|try (it )?(for )?free|create (an )?account/i.test(x));
  const plg = (pricing.freePlan ? 2 : 0) + (pricing.freeTrial ? 1 : 0) + (signupCta ? 1 : 0);
  const app = sc.get("app_store");
  const product = build(
    "product",
    Math.max(Math.min(3, plg), app?.strength ?? 0),
    Boolean(pricing.evidenceRefs.length || home),
    [pricing.freePlan && "free plan", pricing.freeTrial && "free trial", signupCta && "self-serve signup CTA", app && app.strength > 0 && app.signal.split(";")[0]].filter(Boolean).join(", ") || "No self-serve entry observed",
    uniq([...pricing.evidenceRefs, home?.id, ...(app?.strength ? app.evidence : [])]),
  );

  // Partnerships: integrations directory + affiliate program.
  const aff = sc.get("affiliate");
  const integrations = seo.integrationPages >= 50 ? 3 : seo.integrationPages >= 10 ? 2 : D(keyPages).integrations ? 1 : 0;
  const partnerships = build(
    "partnerships",
    Math.max(integrations, aff?.strength ?? 0),
    Boolean(keyPages || seo.observed),
    [seo.integrationPages && `${plural(seo.integrationPages, "integration page")}`, !seo.integrationPages && D(keyPages).integrations && "integrations page", aff && aff.strength > 0 && aff.signal].filter(Boolean).join("; ") || "No partner program or integration directory observed",
    uniq([keyPages?.id, ...seo.evidenceRefs.slice(0, 1), ...(aff?.evidence ?? [])]),
  );

  return [
    seoCat,
    content,
    product,
    fromChannels("paid", ["paid_meta", "paid_google", "paid_linkedin", "paid_apple", "paid_tiktok", "paid_reddit"], ["paid_meta", "paid_google"]),
    fromChannels("social", ["organic_tiktok", "organic_instagram", "organic_youtube", "organic_x", "organic_linkedin", "founder_led"], ["organic_x", "organic_linkedin", "organic_instagram"]),
    fromChannels("community", ["community", "reddit_marketing", "launches"], ["community", "reddit_marketing"]),
    partnerships,
    fromChannels("sales", ["sales_led"], ["sales_led"]),
  ];
}

function timelineOf(c: CompanyInput): TimelineEvent[] {
  const wb = finder(c.evidence).find("wayback", "Homepage history");
  const history: any[] = D(wb).history ?? [];
  if (!wb || !history.length) return [];
  const events: TimelineEvent[] = [{ date: history[0].date, title: "First archived homepage", detail: history[0].h1 || history[0].title, evidenceRefs: [wb.id] }];
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1];
    const b = history[i];
    const pa = (a.h1 || a.title || "").trim();
    const pb = (b.h1 || b.title || "").trim();
    if (pa && pb && pa.toLowerCase() !== pb.toLowerCase()) events.push({ date: b.date, title: "Homepage messaging changed", detail: `"${pa}" → "${pb}"`, evidenceRefs: [wb.id] });
  }
  return events;
}

const confidenceFor = (evs: (EvidenceInput | undefined)[], inferred: boolean): Level => {
  const list = evs.filter((e): e is EvidenceInput => Boolean(e));
  if (!list.length || list.some(e => e.reliability === "low")) return "low";
  const high = list.every(e => e.reliability === "high");
  if (!inferred) return high ? "high" : "medium";
  return high && new Set(list.map(e => e.source)).size >= 2 ? "high" : high ? "medium" : "low";
};

export function insightsFor(c: CompanyInput, profile: CompanyProfile): Insight[] {
  const { find, all } = finder(c.evidence);
  const out: Insight[] = [];
  const add = (rule: string, priority: number, i: Omit<Insight, "key" | "domain" | "rank" | "generatedBy">) =>
    out.push({ key: `${c.domain}:${rule}`, domain: c.domain, rank: priority, generatedBy: "rules", ...i });
  const sm = find("seo", "Sitemap");
  const money = find("website", "Monetization");
  const demo = find("website", "Demo / contact-sales");
  const home = find("website", "Homepage positioning");
  const seo = profile.seo;
  const cat = (k: Category) => profile.categories.find(x => x.category === k)!;

  if (seo.comparisonPages >= 5)
    add("comparison-seo", 90, {
      category: "seo",
      kind: "inferred",
      title: `${c.brand} targets comparison search intent`,
      explanation: `${plural(seo.comparisonPages, "comparison or alternatives page")} found in the sitemap.`,
      whyItMatters: "Comparison pages reach buyers who are already evaluating options.",
      confidence: confidenceFor([sm], true) === "low" ? "low" : seo.comparisonPages >= 20 ? "high" : "medium",
      evidenceRefs: uniq([sm?.id]),
      limitations: "The sitemap shows which pages exist, not how much search traffic they get.",
    });

  if (seo.integrationPages >= 10)
    add("integrations", 80, {
      category: "partnerships",
      kind: "inferred",
      title: `Integrations are a discovery channel for ${c.brand}`,
      explanation: `${plural(seo.integrationPages, "integration page")} found in the sitemap.`,
      whyItMatters: "Each integration page can rank for searches like \"<tool> + <tool>\" and shows ecosystem depth to buyers.",
      confidence: seo.integrationPages >= 50 ? "high" : "medium",
      evidenceRefs: uniq([sm?.id]),
      limitations: "Page counts come from the sitemap. Search performance is not measured.",
    });

  if (seo.programmaticFamilies.length)
    add("programmatic-seo", 75, {
      category: "seo",
      kind: "observed",
      title: `${c.brand} publishes templated page families at scale`,
      explanation: `${seo.programmaticFamilies.slice(0, 3).map(f => `${f.path} (${f.count.toLocaleString("en-US")} pages)`).join(", ")}.`,
      whyItMatters: "Programmatic pages cover long-tail searches that single articles can't reach.",
      confidence: "high",
      evidenceRefs: uniq([sm?.id]),
    });

  if (seo.contentUpdates90d >= 6)
    add("content-cadence", 60, {
      category: "content",
      kind: "observed",
      title: `${c.brand} publishes content steadily`,
      explanation: `${plural(seo.contentUpdates90d, "content page")} updated in the last 90 days, based on sitemap dates.`,
      whyItMatters: "A steady publishing rhythm suggests content is a deliberate acquisition investment.",
      confidence: "medium",
      evidenceRefs: uniq([sm?.id]),
      limitations: "Sitemap dates can include edits, not only new posts.",
    });

  const pr = profile.pricing;
  if (pr.freePlan || pr.freeTrial)
    add("self-serve", 85, {
      category: "product",
      kind: "inferred",
      title: "Product-led acquisition appears important",
      explanation: `${c.brand} offers ${[pr.freePlan && "a free plan", pr.freeTrial && (pr.trialDays ? `a ${pr.trialDays}-day trial` : "a free trial")].filter(Boolean).join(" and ")}${cat("product").summary.includes("signup") ? " and leads with a self-serve signup CTA" : ""}.`,
      whyItMatters: "Free entry lowers the cost of trying the product, so the product itself does part of the selling.",
      confidence: confidenceFor([money, home], true),
      evidenceRefs: uniq([money?.id, home?.id]),
    });

  if (pr.salesAssisted)
    add("sales-assisted", 65, {
      category: "sales",
      kind: "inferred",
      title: `${c.brand} runs a sales-assisted motion for larger customers`,
      explanation: [demo && "A demo or contact-sales page exists", money && D(money).contactSales && "pricing mentions a sales-assisted or enterprise tier"].filter(Boolean).join(", and ") + ".",
      whyItMatters: "A sales path alongside self-serve usually targets higher-value accounts.",
      confidence: confidenceFor([demo, money], true),
      evidenceRefs: uniq([demo?.id, money?.id]),
    });

  if (money && pr.prices.length)
    add("pricing-model", 55, {
      category: "pricing",
      kind: "observed",
      title: `Pricing model: ${pr.model}`,
      explanation: `Public prices include ${pr.prices.slice(0, 4).join(", ")}.`,
      confidence: "high",
      evidenceRefs: [money.id],
      limitations: "Extracted from page text. Regional or hidden plans may differ.",
    });

  const paid = cat("paid");
  if (paid.strength >= 2)
    add("paid", 80, {
      category: "paid",
      kind: "inferred",
      title: "Paid ads appear to be a real acquisition channel",
      explanation: paid.summary,
      whyItMatters: "Ads that keep running for months are usually ones that pay back.",
      confidence: "high",
      evidenceRefs: paid.evidenceRefs,
      limitations: "Ad libraries show which ads exist, not how much is spent.",
    });
  else if (paid.strength === 1)
    add("paid-pixels", 30, {
      category: "paid",
      kind: "hypothesis",
      title: "Ad tracking is installed, ads not confirmed",
      explanation: paid.summary,
      confidence: "low",
      evidenceRefs: paid.evidenceRefs,
      limitations: "A pixel can be used for retargeting or analytics only.",
    });

  const social = cat("social");
  if (social.strength >= 2)
    add("social", 70, {
      category: "social",
      kind: "inferred",
      title: "Social channels drive meaningful attention",
      explanation: social.summary,
      confidence: "medium",
      evidenceRefs: social.evidenceRefs,
    });

  const hn = all("hackernews")[0];
  const best = Math.max(0, ...((Array.isArray(hn?.data) ? (hn!.data as any[]) : (D(hn).top ?? [])) as any[]).map(x => Number(x.points ?? 0)));
  if (hn && /best (\d+) points/.test(hn.title)) {
    const pts = Number(hn.title.match(/best (\d+) points/)?.[1] ?? best);
    if (pts >= 100)
      add("hn", 50, {
        category: "community",
        kind: "observed",
        title: `${c.brand} has a strong Hacker News launch history`,
        explanation: hn.title.replace(/^Hacker News:\s*/, "") + ".",
        whyItMatters: "Developer and early-adopter communities respond to the product, not just marketing.",
        confidence: "high",
        evidenceRefs: [hn.id],
      });
  }

  const apps = all("appstore");
  if (apps.length)
    add("apps", 45, {
      category: "product",
      kind: "observed",
      title: `${c.brand} ships mobile apps`,
      explanation: apps.map(a => a.title).join("; "),
      confidence: "high",
      evidenceRefs: apps.map(a => a.id),
    });

  const moves = profile.timeline.filter(t => t.title === "Homepage messaging changed");
  if (moves.length) {
    const last = moves[moves.length - 1]!;
    add("positioning-shift", 70, {
      category: "positioning",
      kind: "observed",
      title: `Homepage messaging changed ${plural(moves.length, "time")} in the archive`,
      explanation: `Most recent change (${last.date}): ${last.detail}.`,
      whyItMatters: "Repeated repositioning shows which message the company is converging on.",
      confidence: "high",
      evidenceRefs: last.evidenceRefs,
      limitations: "Based on a sample of archived snapshots, not every change.",
    });
  }

  if (seo.llmsTxt)
    add("geo", 35, {
      category: "seo",
      kind: "observed",
      title: `${c.brand} prepares for AI search`,
      explanation: "The site publishes an llms.txt file for AI assistants.",
      confidence: "high",
      evidenceRefs: seo.evidenceRefs.slice(-1),
    });

  return out.filter(i => i.evidenceRefs.length).sort((a, b) => b.rank - a.rank);
}

export function profileOf(c: CompanyInput): CompanyProfile {
  const { find } = finder(c.evidence);
  const home = find("website", "Homepage positioning");
  const h = D(home);
  const pricing = pricingOf(c);
  const seo = seoOf(c);
  const categories = categoriesOf(c, pricing, seo);

  const ranked = categories.filter(x => x.signal === "strong" || x.signal === "moderate").sort((a, b) => b.strength - a.strength);
  const pillars: Statement[] = ranked.slice(0, 5).map(x => ({ text: `${PILLAR[x.category]}: ${x.summary}`, evidenceRefs: x.evidenceRefs }));
  const weakest = categories.find(x => x.coverage === "no_result" && ["community", "social", "content", "partnerships"].includes(x.category));
  const tags = [
    pricing.freePlan || pricing.freeTrial ? "Self-serve" : null,
    pricing.salesAssisted ? "Sales-assisted" : null,
    pricing.usageBased ? "Usage-based" : pricing.perSeat ? "Per seat" : null,
    categories.find(x => x.category === "product")?.summary.includes("App Store") || c.evidence.some(e => e.source === "appstore") ? "Mobile app" : null,
    seo.locales.length > 2 ? "Multi-language" : null,
  ].filter((t): t is string => Boolean(t));

  return {
    domain: c.domain,
    brand: c.brand,
    role: c.role,
    headline: h.h1?.[0] || h.title || undefined,
    whatTheyDo: home ? { text: h.metaDescription || h.h1?.[0] || h.title, evidenceRefs: [home.id] } : null,
    tags,
    categories,
    pricing,
    seo,
    strategy: {
      pillars,
      strongest: ranked[0] ? { text: `${PILLAR[ranked[0].category]} (${ranked[0].summary})`, evidenceRefs: ranked[0].evidenceRefs } : undefined,
      weakness: weakest ? { text: `Limited public evidence of ${weakest.label.toLowerCase()} activity`, evidenceRefs: weakest.evidenceRefs } : undefined,
    },
    timeline: timelineOf(c),
  };
}
