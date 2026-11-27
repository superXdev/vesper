// Database access for research, runs, snapshots and their evidence.
import { AREA_LABELS, AREAS, parseTarget, TERMINAL, type Analysis, type Area, type AreaResult, type CompanyContent, type CompanyInput, type CompanyRef, type ContentItem, type Discovered, type EvidenceInput, type EvidenceItem, type ResearchDetail, type ResearchSummary, type RunDetail, type RunStatus, type RunSummary, type Scope } from "@vesper/core";
import { db, defaultWorkspace, schema as s } from "@vesper/db";
import { and, asc, count, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";

export class HttpError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export const MAX_COMPETITORS = 4;
const PREFIXES = ["A", "B", "C", "D", "E"];

/** Which areas each research scope collects. Website always runs: it discovers handles for the rest. */
export const SCOPE_AREAS: Record<Scope, Area[]> = {
  full: AREAS,
  strategy: AREAS,
  channels: ["website", "seo", "apps", "paid", "social", "community"],
  seo_content: ["website", "seo", "history", "social"],
  ads_creative: ["website", "paid", "social"],
  pricing_positioning: ["website", "seo", "history"],
};

/** Validate and normalize a company input to a public website domain. */
export function normalizeDomain(input: string): { domain: string; name: string } {
  let t;
  try {
    t = parseTarget(input);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : "Invalid company URL");
  }
  if (t.kind !== "website" || !t.domain) throw new HttpError(400, `Enter the company's website (for example stripe.com), not an app store link: ${input}`);
  return { domain: t.domain, name: t.brand ?? t.domain };
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** The icon the site declares for itself: SVG first, then the largest apple-touch-icon or link rel=icon. */
function faviconOf(logos?: { url: string; source: string; size?: number }[]): string | null {
  const score = (l: { url: string; source: string; size?: number }) => (/\.svg(\?|$)/i.test(l.url) ? 1000 : (l.size ?? (l.source === "apple-touch-icon" ? 180 : 32)));
  const icons = (logos ?? []).filter(l => l.source === "apple-touch-icon" || l.source === "icon");
  return icons.sort((a, b) => score(b) - score(a))[0]?.url ?? null;
}

const companyRef = (c: typeof s.companies.$inferSelect): CompanyRef => ({ id: c.id, domain: c.domain, name: c.name, description: c.description, logoUrl: c.logoUrl, watched: c.watched });

const runSummary = (r: typeof s.runs.$inferSelect): RunSummary => ({
  id: r.id,
  researchId: r.researchId,
  status: r.status,
  aiProvider: r.aiProvider,
  generatedBy: (r.analysis as Analysis | null)?.generatedBy,
  createdAt: r.createdAt.toISOString(),
  finishedAt: iso(r.finishedAt),
});

async function upsertCompany(workspaceId: string, domain: string, name: string) {
  await db.insert(s.companies).values({ workspaceId, domain, name }).onConflictDoNothing();
  const row = await db.query.companies.findFirst({ where: and(eq(s.companies.workspaceId, workspaceId), eq(s.companies.domain, domain)) });
  return row!;
}

// ---- Research ----------------------------------------------------------------------

export async function createResearch(input: { target: string; competitors?: string[]; scope?: Scope }): Promise<{ researchId: string; runId: string }> {
  const target = normalizeDomain(input.target);
  const seen = new Set([target.domain]);
  const competitors = (input.competitors ?? [])
    .map(c => c.trim())
    .filter(Boolean)
    .map(normalizeDomain)
    .filter(c => !seen.has(c.domain) && seen.add(c.domain));
  if (competitors.length > MAX_COMPETITORS) throw new HttpError(400, `Add up to ${MAX_COMPETITORS} competitors`);

  const { workspaceId, projectId } = await defaultWorkspace();
  const targetRow = await upsertCompany(workspaceId, target.domain, target.name);
  const competitorRows: (typeof s.companies.$inferSelect)[] = [];
  for (const c of competitors) competitorRows.push(await upsertCompany(workspaceId, c.domain, c.name));

  const researchId = await db.transaction(async tx => {
    const [r] = await tx.insert(s.research).values({ workspaceId, projectId, targetCompanyId: targetRow.id, scope: input.scope ?? "full" }).returning();
    await tx.insert(s.researchCompanies).values([
      { researchId: r!.id, companyId: targetRow.id, role: "target", position: 0 },
      ...competitorRows.map((c, i) => ({ researchId: r!.id, companyId: c.id, role: "competitor" as const, position: i + 1 })),
    ]);
    return r!.id;
  });
  const runId = await createRun(researchId);
  return { researchId, runId };
}

/** A new run (first run or manual refresh): one snapshot per company with pending areas. */
export async function createRun(researchId: string, opts: { aiProvider?: string; aiModel?: string } = {}): Promise<string> {
  const r = await db.query.research.findFirst({ where: eq(s.research.id, researchId), with: { companies: { orderBy: asc(s.researchCompanies.position) } } });
  if (!r) throw new HttpError(404, "Research not found");
  const active = await db.query.runs.findFirst({ where: and(eq(s.runs.researchId, researchId), sql`${s.runs.status} not in ('completed','partial','failed','cancelled')`) });
  if (active) throw new HttpError(409, "Research is already running");
  const areas = SCOPE_AREAS[r.scope];

  return db.transaction(async tx => {
    const [run] = await tx
      .insert(s.runs)
      .values({ researchId, aiProvider: opts.aiProvider ?? process.env.AI_PROVIDER ?? "none", aiModel: opts.aiModel ?? (process.env.AI_MODEL || null) })
      .returning();
    const snaps = await tx
      .insert(s.snapshots)
      .values(r.companies.map((c, i) => ({ runId: run!.id, companyId: c.companyId, role: c.role, prefix: PREFIXES[i]! })))
      .returning();
    await tx.insert(s.sourceRuns).values(snaps.flatMap(sn => areas.map(area => ({ snapshotId: sn.id, area }))));
    return run!.id;
  }).catch((err: { code?: string; cause?: { code?: string } }) => {
    // 23505: runs_one_active, another request started a run first.
    if (err?.code === "23505" || err?.cause?.code === "23505") throw new HttpError(409, "Research is already running");
    throw err;
  });
}

export async function listResearch(): Promise<ResearchSummary[]> {
  const { workspaceId } = await defaultWorkspace();
  const rows = await db.query.research.findMany({
    where: eq(s.research.workspaceId, workspaceId),
    orderBy: desc(s.research.createdAt),
    limit: 200,
    with: { target: true, companies: { with: { company: true }, orderBy: asc(s.researchCompanies.position) }, runs: { orderBy: desc(s.runs.createdAt) } },
  });
  // One extra query for every target's favicon: the newest run per research whose snapshot found one.
  const runIds = rows.flatMap(r => r.runs.map(run => run.id));
  const icons = new Map<string, string>();
  if (runIds.length) {
    const snaps = await db
      .select({ runId: s.snapshots.runId, identity: s.snapshots.identity })
      .from(s.snapshots)
      .where(and(inArray(s.snapshots.runId, runIds), eq(s.snapshots.role, "target")));
    for (const sn of snaps) {
      const url = faviconOf((sn.identity as { logos?: { url: string; source: string; size?: number }[] } | null)?.logos);
      if (url) icons.set(sn.runId, url);
    }
  }
  return rows.map(r => {
    const summary = toSummary(r);
    const run = r.runs.find(x => icons.has(x.id));
    return { ...summary, target: { ...summary.target, faviconUrl: run ? icons.get(run.id)! : null } };
  });
}

function toSummary(r: Awaited<ReturnType<typeof getResearchRow>> & {}): ResearchSummary {
  return {
    id: r.id,
    scope: r.scope,
    createdAt: r.createdAt.toISOString(),
    target: companyRef(r.target),
    competitors: r.companies.filter(c => c.role === "competitor").map(c => companyRef(c.company)),
    latestRun: r.runs[0] ? runSummary(r.runs[0]) : null,
    runCount: r.runs.length,
  };
}

const getResearchRow = (id: string) =>
  db.query.research.findFirst({
    where: eq(s.research.id, id),
    with: { target: true, companies: { with: { company: true }, orderBy: asc(s.researchCompanies.position) }, runs: { orderBy: desc(s.runs.createdAt) } },
  });

export async function getResearch(id: string): Promise<ResearchDetail> {
  const r = await getResearchRow(id);
  if (!r) throw new HttpError(404, "Research not found");
  return { ...toSummary(r), runs: r.runs.map(runSummary) };
}

export async function deleteResearch(id: string): Promise<void> {
  const r = await db.query.research.findFirst({ where: eq(s.research.id, id), with: { runs: true } });
  if (!r) throw new HttpError(404, "Research not found");
  if (r.runs.some(x => !TERMINAL.includes(x.status))) throw new HttpError(409, "Cancel the running research before deleting it");
  await db.delete(s.research).where(eq(s.research.id, id));
}

// ---- Runs ----------------------------------------------------------------------------

export async function getRunRow(runId: string) {
  return db.query.runs.findFirst({ where: eq(s.runs.id, runId) });
}

export async function getRun(runId: string): Promise<RunDetail> {
  const run = await db.query.runs.findFirst({
    where: eq(s.runs.id, runId),
    with: { snapshots: { with: { company: true, sourceRuns: true }, orderBy: asc(s.snapshots.prefix) } },
  });
  if (!run) throw new HttpError(404, "Run not found");
  const counts = run.snapshots.length
    ? await db
        .select({ snapshotId: s.evidence.snapshotId, area: s.evidence.area, n: count() })
        .from(s.evidence)
        .where(inArray(s.evidence.snapshotId, run.snapshots.map(x => x.id)))
        .groupBy(s.evidence.snapshotId, s.evidence.area)
    : [];
  const n = (snap: string, area: string) => counts.find(c => c.snapshotId === snap && c.area === area)?.n ?? 0;
  return {
    ...runSummary(run),
    error: run.error,
    startedAt: iso(run.startedAt),
    analysis: (run.analysis as Analysis | null) ?? null,
    sourcesChecked: counts.reduce((t, c) => t + c.n, 0),
    progress: run.snapshots.map(sn => ({
      companyId: sn.companyId,
      domain: sn.company.domain,
      brand: sn.brand ?? sn.company.name,
      role: sn.role,
      prefix: sn.prefix,
      status: sn.status,
      logoUrl: (sn.identity as { logo?: string } | null)?.logo ?? sn.company.logoUrl,
      faviconUrl: faviconOf((sn.identity as { logos?: { url: string; source: string; size?: number }[] } | null)?.logos),
      areas: [...sn.sourceRuns]
        .sort((a, b) => AREAS.indexOf(a.area as Area) - AREAS.indexOf(b.area as Area))
        .map(sr => ({ area: sr.area, label: AREA_LABELS[sr.area] ?? sr.area, status: sr.status, reason: sr.reason, evidenceCount: n(sn.id, sr.area) })),
    })),
  };
}

export async function setRunStatus(runId: string, status: RunStatus, extra: Partial<typeof s.runs.$inferInsert> = {}): Promise<void> {
  await db.update(s.runs).set({ status, ...extra }).where(eq(s.runs.id, runId));
}

/** Mark a queued or running run as cancelled. Returns false if it already finished. */
export async function cancelRun(runId: string): Promise<boolean> {
  const res = await db
    .update(s.runs)
    .set({ status: "cancelled", finishedAt: new Date() })
    .where(and(eq(s.runs.id, runId), sql`${s.runs.status} not in ('completed','partial','failed','cancelled')`))
    .returning({ id: s.runs.id });
  if (!res.length) {
    if (!(await getRunRow(runId))) throw new HttpError(404, "Run not found");
    return false;
  }
  // Areas that never finished show as skipped, not stuck in "running".
  await db
    .update(s.sourceRuns)
    .set({ status: "skipped", reason: "Cancelled", updatedAt: new Date() })
    .where(and(inArray(s.sourceRuns.snapshotId, db.select({ id: s.snapshots.id }).from(s.snapshots).where(eq(s.snapshots.runId, runId))), inArray(s.sourceRuns.status, ["pending", "running"])));
  return true;
}

// ---- Worker helpers ---------------------------------------------------------------------

export async function runForWorker(runId: string) {
  return db.query.runs.findFirst({
    where: eq(s.runs.id, runId),
    with: { research: true, snapshots: { with: { company: true, sourceRuns: true }, orderBy: asc(s.snapshots.prefix) } },
  });
}

export async function maxRefSeq(snapshotId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`coalesce(max(substring(${s.evidence.ref} from 2)::int), 0)` })
    .from(s.evidence)
    .where(eq(s.evidence.snapshotId, snapshotId));
  return Number(row?.n ?? 0);
}

export async function markArea(snapshotId: string, area: string, status: "running" | "ok" | "skipped" | "error", reason?: string, ms?: number): Promise<void> {
  await db
    .update(s.sourceRuns)
    .set({ status, reason: reason ?? null, ms: ms ?? null, updatedAt: new Date() })
    .where(and(eq(s.sourceRuns.snapshotId, snapshotId), eq(s.sourceRuns.area, area)));
}

/** Persist one finished area atomically: evidence, unknowns, status and the discovered handles needed to resume. */
export async function saveArea(snapshotId: string, result: AreaResult, found: Discovered): Promise<void> {
  await db.transaction(async tx => {
    // A retried area replaces its earlier partial rows.
    await tx.delete(s.evidence).where(and(eq(s.evidence.snapshotId, snapshotId), eq(s.evidence.area, result.area)));
    await tx.delete(s.unknowns).where(and(eq(s.unknowns.snapshotId, snapshotId), eq(s.unknowns.area, result.area)));
    if (result.evidence.length)
      await tx.insert(s.evidence).values(
        result.evidence.map(e => ({
          snapshotId,
          ref: e.id,
          area: result.area,
          source: e.source,
          kind: e.kind,
          title: e.title,
          url: e.url ?? null,
          method: e.method,
          reliability: e.reliability,
          observedAt: new Date(e.observedAt),
          data: e.data ?? null,
        })),
      );
    if (result.unknowns.length)
      await tx.insert(s.unknowns).values(result.unknowns.map(u => ({ snapshotId, area: result.area, channel: String(u.channel), reason: u.reason, manualCheck: u.manualCheck ?? null })));
    await tx
      .update(s.sourceRuns)
      .set({ status: result.state, reason: result.reason ?? null, ms: result.ms, updatedAt: new Date() })
      .where(and(eq(s.sourceRuns.snapshotId, snapshotId), eq(s.sourceRuns.area, result.area)));
    await tx.update(s.snapshots).set({ discovered: found, status: "running" }).where(eq(s.snapshots.id, snapshotId));
  });
}

export async function finishSnapshot(snapshotId: string, values: Partial<typeof s.snapshots.$inferInsert>): Promise<void> {
  await db.update(s.snapshots).set({ finishedAt: new Date(), ...values }).where(eq(s.snapshots.id, snapshotId));
}

export async function updateCompany(id: string, values: Partial<Pick<typeof s.companies.$inferInsert, "name" | "description" | "logoUrl" | "watched">>): Promise<void> {
  await db.update(s.companies).set(values).where(eq(s.companies.id, id));
}

type EvidenceRow = typeof s.evidence.$inferSelect;
const toEvidenceInput = (e: EvidenceRow): EvidenceInput => ({
  id: e.ref,
  source: e.source,
  area: e.area,
  kind: e.kind,
  title: e.title,
  url: e.url,
  observedAt: e.observedAt.toISOString(),
  data: e.data,
  reliability: e.reliability,
  method: e.method,
});

export async function snapshotEvidence(snapshotId: string): Promise<EvidenceInput[]> {
  const rows = await db.select().from(s.evidence).where(eq(s.evidence.snapshotId, snapshotId));
  return rows.sort((a, b) => Number(a.ref.slice(1)) - Number(b.ref.slice(1))).map(toEvidenceInput);
}

export async function snapshotUnknowns(snapshotId: string) {
  return db.select().from(s.unknowns).where(eq(s.unknowns.snapshotId, snapshotId));
}

/** The latest earlier finished snapshot of the same company, from any research (for change detection). */
export async function previousSnapshot(companyId: string, before: Date, excludeRunId: string): Promise<CompanyInput["previous"]> {
  const prev = await db.query.snapshots.findFirst({
    where: and(eq(s.snapshots.companyId, companyId), lt(s.snapshots.createdAt, before), ne(s.snapshots.runId, excludeRunId), inArray(s.snapshots.status, ["ok"])),
    orderBy: desc(s.snapshots.createdAt),
  });
  if (!prev) return undefined;
  return { capturedAt: prev.createdAt.toISOString(), evidence: await snapshotEvidence(prev.id), scorecard: (prev.scorecard as CompanyInput["scorecard"]) ?? [] };
}

/** Persist analysis plus queryable insight/opportunity rows; ids are written back into the analysis JSON. */
export async function saveAnalysis(runId: string, analysis: Analysis, companyIds: Map<string, string>, status: RunStatus): Promise<void> {
  await db.transaction(async tx => {
    await tx.delete(s.insights).where(eq(s.insights.runId, runId));
    await tx.delete(s.opportunities).where(eq(s.opportunities.runId, runId));
    if (analysis.insights.length) {
      const rows = await tx
        .insert(s.insights)
        .values(
          analysis.insights.map((i, n) => ({
            runId,
            companyId: i.domain ? (companyIds.get(i.domain) ?? null) : null,
            category: i.category,
            kind: i.kind,
            title: i.title,
            explanation: i.explanation,
            whyItMatters: i.whyItMatters ?? null,
            confidence: i.confidence,
            evidenceRefs: i.evidenceRefs,
            limitations: i.limitations ?? null,
            rank: analysis.insights.length - n,
            generatedBy: i.generatedBy,
          })),
        )
        .returning({ id: s.insights.id });
      rows.forEach((r, n) => (analysis.insights[n]!.id = r.id));
    }
    if (analysis.opportunities.length) {
      const rows = await tx
        .insert(s.opportunities)
        .values(
          analysis.opportunities.map((o, n) => ({
            runId,
            title: o.title,
            whyItExists: o.whyItExists,
            marketPattern: o.marketPattern,
            potential: o.potential,
            confidence: o.confidence,
            effort: o.effort,
            suggestedExperiment: o.suggestedExperiment,
            assumptions: o.assumptions,
            evidenceRefs: o.evidenceRefs,
            rank: analysis.opportunities.length - n,
            generatedBy: o.generatedBy,
          })),
        )
        .returning({ id: s.opportunities.id });
      rows.forEach((r, n) => (analysis.opportunities[n]!.id = r.id));
    }
    await tx.update(s.runs).set({ analysis, status, finishedAt: new Date() }).where(eq(s.runs.id, runId));
  });
}

// ---- Evidence reads ------------------------------------------------------------------------

export async function runEvidence(runId: string, filter: { refs?: string[]; area?: string; domain?: string } = {}): Promise<EvidenceItem[]> {
  const conds = [eq(s.snapshots.runId, runId)];
  if (filter.refs?.length) conds.push(inArray(s.evidence.ref, filter.refs.map(r => r.toUpperCase())));
  if (filter.area) conds.push(eq(s.evidence.area, filter.area));
  if (filter.domain) conds.push(eq(s.companies.domain, filter.domain));
  const rows = await db
    .select({ e: s.evidence, domain: s.companies.domain, name: s.companies.name, brand: s.snapshots.brand })
    .from(s.evidence)
    .innerJoin(s.snapshots, eq(s.evidence.snapshotId, s.snapshots.id))
    .innerJoin(s.companies, eq(s.snapshots.companyId, s.companies.id))
    .where(and(...conds))
    .limit(500);
  const now = Date.now();
  return rows
    .map(({ e, domain, name, brand }) => ({
      ...toEvidenceInput(e),
      ref: e.ref,
      domain,
      brand: brand ?? name,
      ageDays: Math.max(0, Math.floor((now - e.observedAt.getTime()) / 86_400_000)),
    }))
    .map(({ id: _id, ...rest }) => rest as EvidenceItem)
    .sort((a, b) => a.ref.localeCompare(b.ref, "en", { numeric: true }));
}

// ---- Content reads -------------------------------------------------------------------------

const SOCIAL_PLATFORMS = new Set<ContentItem["platform"]>(["tiktok", "instagram", "youtube", "x", "linkedin"]);
/** jsonb turns NaN into null, so anything that isn't a finite number counts as missing. */
const metric = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : -1);

/** Organic posts and videos per company for one run, most viewed first. Ads and Reddit threads are left out. */
export async function runContent(runId: string): Promise<CompanyContent[]> {
  const run = await db.query.runs.findFirst({
    where: eq(s.runs.id, runId),
    columns: { id: true },
    with: { snapshots: { with: { company: true }, orderBy: asc(s.snapshots.prefix) } },
  });
  if (!run) throw new HttpError(404, "Run not found");
  return run.snapshots.map(sn => ({
    domain: sn.company.domain,
    brand: sn.brand ?? sn.company.name,
    role: sn.role,
    items: ((sn.content as ContentItem[] | null) ?? [])
      .filter(c => SOCIAL_PLATFORMS.has(c.platform) && (c.kind === "video" || c.kind === "post"))
      .sort((a, b) => metric(b.metrics?.views) - metric(a.metrics?.views) || metric(b.metrics?.likes) - metric(a.metrics?.likes) || (b.date ?? "").localeCompare(a.date ?? "")),
  }));
}

export async function latestRunFor(researchId: string, terminalOnly = false) {
  return db.query.runs.findFirst({
    where: terminalOnly ? and(eq(s.runs.researchId, researchId), inArray(s.runs.status, ["completed", "partial"])) : eq(s.runs.researchId, researchId),
    orderBy: desc(s.runs.createdAt),
  });
}
