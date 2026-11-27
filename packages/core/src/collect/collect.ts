// Collects public evidence for one company. Adapted from reverse-engineer-marketing's
// reverseEngineer() (MIT). Changes: per-area callbacks so each area persists on its own,
// resume support (skip finished areas, restore discovered handles), evidence metadata
// (method, reliability) and an area label on every evidence item.
import { scorecard, type ChannelScore } from "../analyze/scorecard.js";
import { runSource, skip, type Ctx, type Discovered } from "./context.js";
import { EvidenceStore, type ContentItem, type Evidence, type SourceName, type Unknown } from "./evidence.js";
import { collectAppleAds } from "./sources/apple-ads.js";
import { collectAppStore, collectHackerNews, collectWayback } from "./sources/free.js";
import type { LogoCandidate } from "./sources/html.js";
import { rankLogos } from "./sources/identity.js";
import { collectPaid } from "./sources/paid.js";
import { collectCommunity, collectFounders, mergeFounders, type Founder } from "./sources/people.js";
import { scrapeCreatorsFromEnv } from "./sources/scrapecreators.js";
import { collectSeo } from "./sources/seo.js";
import { collectSocial } from "./sources/social.js";
import { collectWebsite } from "./sources/website.js";
import { parseTarget, type Target } from "./target.js";

export type Area = "website" | "seo" | "history" | "apps" | "paid" | "social" | "founders" | "community";
export const AREAS: Area[] = ["website", "seo", "history", "apps", "paid", "social", "founders", "community"];

export { AREA_LABELS } from "../types.js";

const SOURCE_AREA: Record<SourceName, Area> = {
  website: "website",
  tracking: "website",
  seo: "seo",
  wayback: "history",
  appstore: "apps",
  apple_ads: "apps",
  hackernews: "apps",
  producthunt: "apps",
  meta_ads: "paid",
  google_ads: "paid",
  linkedin_ads: "paid",
  reddit_ads: "paid",
  tiktok: "social",
  instagram: "social",
  youtube: "social",
  x: "social",
  linkedin: "social",
  threads: "social",
  founders: "founders",
  wikidata: "founders",
  reddit: "community",
};

export type Reliability = "high" | "medium" | "low";

/** How the evidence was obtained and how much to trust it. First-party pages and official libraries rank highest. */
const SOURCE_META: Record<SourceName, { method: string; reliability: Reliability }> = {
  website: { method: "Company website (HTML)", reliability: "high" },
  tracking: { method: "Page scripts and tag containers", reliability: "high" },
  seo: { method: "Sitemap and robots.txt", reliability: "high" },
  wayback: { method: "Wayback Machine archive", reliability: "high" },
  appstore: { method: "App Store / Google Play listing", reliability: "high" },
  apple_ads: { method: "Apple Ad Repository (EU)", reliability: "high" },
  hackernews: { method: "Hacker News search", reliability: "high" },
  producthunt: { method: "Product Hunt", reliability: "medium" },
  meta_ads: { method: "Meta Ad Library", reliability: "high" },
  google_ads: { method: "Google Ads Transparency", reliability: "high" },
  linkedin_ads: { method: "LinkedIn Ad Library", reliability: "high" },
  reddit_ads: { method: "Reddit ads", reliability: "medium" },
  tiktok: { method: "TikTok profile", reliability: "medium" },
  instagram: { method: "Instagram profile", reliability: "medium" },
  youtube: { method: "YouTube channel", reliability: "medium" },
  x: { method: "X profile", reliability: "medium" },
  linkedin: { method: "LinkedIn company page", reliability: "medium" },
  threads: { method: "Threads profile", reliability: "medium" },
  founders: { method: "Founder discovery (site, Wikidata, search)", reliability: "low" },
  wikidata: { method: "Wikidata", reliability: "medium" },
  reddit: { method: "Reddit search", reliability: "medium" },
};

export interface CollectedEvidence extends Evidence {
  area: Area;
  method: string;
  reliability: Reliability;
}

export type AreaState = "running" | "ok" | "skipped" | "error";

export interface AreaResult {
  area: Area;
  state: Exclude<AreaState, "running">;
  reason?: string;
  ms: number;
  evidence: CollectedEvidence[];
  unknowns: (Unknown & { area: Area })[];
  /** Posts, videos and ads this area found. */
  content: ContentItem[];
  /** Scrape Creators credits this collection has spent so far, across all areas (null without a key). */
  creditsSpent: number | null;
}

export interface CollectOptions {
  /** Evidence id prefix ("A", "B", …). */
  prefix: string;
  /** Areas already persisted by an earlier attempt (resume). */
  done?: Area[];
  /** Discovered handles from an earlier attempt, so resumed areas still know what to look up. */
  found?: Discovered;
  /** Start numbering after the highest ref already stored for this snapshot. */
  startSeq?: number;
  only?: Area[];
  maxCredits?: number;
  signal?: AbortSignal;
  log?: (msg: string) => void;
  /** `found` is the live discovered-handles object, so callers can persist it for resume. */
  onArea?: (area: Area, state: AreaState, result: AreaResult | undefined, found: Discovered) => Promise<void> | void;
}

export interface CompanyIdentity {
  logo?: string;
  logos: LogoCandidate[];
  founders: Founder[];
}

export interface CompanyCollection {
  target: Target;
  brand: string;
  /** Homepage meta description, if the website area found one (this attempt or an earlier one). */
  description?: string;
  discovered: Discovered;
  scorecard: ChannelScore[];
  evidence: CollectedEvidence[];
  unknowns: (Unknown & { area: Area })[];
  areas: AreaResult[];
  content: ContentItem[];
  identity: CompanyIdentity;
  credits: number | null;
}

export function describeEvidence(e: Evidence): CollectedEvidence {
  const meta = SOURCE_META[e.source] ?? { method: e.source, reliability: "medium" as const };
  return { ...e, area: SOURCE_AREA[e.source] ?? "website", ...meta };
}

const emptyFound = (): Discovered => ({ socials: {}, people: [], appStoreIds: [], playIds: [], logos: [], founderHints: [] });

export async function collectCompany(input: string, opts: CollectOptions): Promise<CompanyCollection> {
  const target = parseTarget(input);
  // One store per area, sharing a ref counter: parallel areas can't misattribute each other's evidence.
  const counter = { n: opts.startSeq ?? 0 };
  const stores = new Map<Area, EvidenceStore>();
  const storeFor = (a: Area) => stores.get(a) ?? stores.set(a, new EvidenceStore(opts.prefix, counter)).get(a)!;
  const sc = scrapeCreatorsFromEnv(opts.maxCredits ?? Number(process.env.SCRAPECREATORS_MAX_CREDITS ?? 50));
  const log = opts.log ?? (() => {});
  const found = opts.found ? structuredClone(opts.found) : emptyFound();
  // One content list per area, so each area's items are saved (and replaced on retry) with that area.
  const contents = new Map<Area, ContentItem[]>();
  const contentFor = (a: Area) => contents.get(a) ?? contents.set(a, []).get(a)!;
  const ctxFor = (a: Area): Ctx => ({ target, store: storeFor(a), sc, log, content: contentFor(a), found });
  const done = new Set(opts.done ?? []);
  const want = (a: Area) => (!opts.only?.length || opts.only.includes(a) || a === "website") && !done.has(a);
  const areas: AreaResult[] = [];

  const timed = async (area: Area, fn: (ctx: Ctx) => Promise<void>) => {
    if (opts.signal?.aborted) return;
    await opts.onArea?.(area, "running", undefined, found);
    const ctx = ctxFor(area);
    const t0 = Date.now();
    await fn(ctx);
    const store = ctx.store;
    const failed = store.runs.filter(r => r.status === "error");
    const skipped = store.runs.filter(r => r.status === "skipped");
    const empty = store.items.length === 0;
    const result: AreaResult = {
      area,
      // Partial failure is still a usable area. No evidence at all means we couldn't look (spec §35: unknown, not none).
      state: empty && failed.length ? "error" : empty ? "skipped" : "ok",
      reason:
        [...failed, ...skipped].map(r => r.reason).filter(Boolean).join("; ") ||
        (empty ? [...new Set(store.unknowns.map(u => u.reason))].slice(0, 2).join("; ") || "No data available" : undefined),
      ms: Date.now() - t0,
      evidence: store.items.map(describeEvidence),
      unknowns: store.unknowns.map(u => ({ ...u, area })),
      content: ctx.content,
      creditsSpent: sc ? sc.spent : null,
    };
    areas.push(result);
    await opts.onArea?.(area, result.state, result, found);
  };

  const apps = async (ctx: Ctx) => {
    await runSource(ctx, "appstore", collectAppStore);
    if (target.url) await Promise.all([runSource(ctx, "apple_ads", collectAppleAds), runSource(ctx, "hackernews", collectHackerNews)]);
  };

  // App-store links: resolve the developer website before anything else needs it.
  if (target.kind !== "website" && want("apps")) {
    await timed("apps", apps);
    done.add("apps");
  }
  if (want("website")) {
    await timed("website", ctx => (target.url ? runSource(ctx, "website", collectWebsite) : Promise.resolve(skip(ctx, "website", "No website found for this app"))));
  }

  const jobs: [Area, (ctx: Ctx) => Promise<void>][] = [
    ["seo", ctx => runSource(ctx, "seo", collectSeo)],
    ["history", ctx => runSource(ctx, "wayback", collectWayback)],
    ["apps", apps],
    ["paid", ctx => runSource(ctx, "paid", collectPaid)],
    ["social", ctx => runSource(ctx, "social", collectSocial)],
    ["founders", ctx => runSource(ctx, "founders", collectFounders)],
    ["community", ctx => runSource(ctx, "community", collectCommunity)],
  ];
  await Promise.all(jobs.filter(([a]) => want(a) && target.url).map(([area, fn]) => timed(area, fn)));

  const all = storeFrom(opts.prefix, areas.flatMap(a => a.evidence), areas.flatMap(a => a.unknowns));
  const logos = rankLogos(found.logos, target.domain);
  return {
    target,
    brand: found.brandName ?? target.brand ?? target.domain ?? input,
    description: found.description,
    discovered: found,
    scorecard: scorecard(all),
    evidence: all.items as CollectedEvidence[],
    unknowns: all.unknowns as (Unknown & { area: Area })[],
    areas,
    content: dedupeContent(areas.flatMap(a => a.content)),
    identity: {
      logo: logos[0]?.url,
      logos,
      founders: (all.bySource("founders")[0]?.data as Founder[] | undefined) ?? mergeFounders(found.founderHints),
    },
    credits: sc ? sc.spent : null,
  };
}

/** One entry per content id, first occurrence wins (areas collect into separate lists, see ctxFor). */
function dedupeContent(items: ContentItem[]): ContentItem[] {
  const seen = new Set<string>();
  return items.filter(it => !seen.has(it.id) && Boolean(seen.add(it.id)));
}

/** Rebuild an EvidenceStore from persisted rows so the deterministic scorecard can be recomputed after a resume. */
export function storeFrom(prefix: string, evidence: Evidence[], unknowns: Unknown[]): EvidenceStore {
  const store = new EvidenceStore(prefix);
  store.items.push(...evidence);
  for (const u of unknowns) store.unknown(u);
  return store;
}
