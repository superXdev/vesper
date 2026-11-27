// Research: create, list, read, delete, and the runs they start.
import { ACTIVE, AREAS, parseTarget, REF_PREFIXES, TERMINAL, type Area, type ResearchDetail, type ResearchSummary, type Scope } from "@vesper/core";
import { db, defaultWorkspace, schema as s } from "@vesper/db";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { HttpError, isUniqueViolation } from "./errors.js";
import { companyRef, faviconOf, runSummary } from "./mappers.js";

/** One target plus up to this many competitors, one evidence prefix each. */
export const MAX_COMPETITORS = REF_PREFIXES.length - 1;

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

async function upsertCompany(workspaceId: string, domain: string, name: string) {
  const [inserted] = await db.insert(s.companies).values({ workspaceId, domain, name }).onConflictDoNothing().returning();
  return inserted ?? (await db.query.companies.findFirst({ where: and(eq(s.companies.workspaceId, workspaceId), eq(s.companies.domain, domain)) }))!;
}

export interface AiChoice {
  aiProvider?: string;
  aiModel?: string;
}

export async function createResearch(input: { target: string; competitors?: string[]; scope?: Scope } & AiChoice): Promise<{ researchId: string; runId: string }> {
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
  const runId = await createRun(researchId, input);
  return { researchId, runId };
}

/** Provider and model for a new run: the request's choice, else the environment defaults. */
const aiFor = (opts: AiChoice) => ({ aiProvider: opts.aiProvider ?? process.env.AI_PROVIDER ?? "none", aiModel: opts.aiModel ?? (process.env.AI_MODEL || null) });

/** A new run (first run or manual refresh): one snapshot per company with pending areas. */
export async function createRun(researchId: string, opts: AiChoice = {}): Promise<string> {
  const r = await db.query.research.findFirst({ where: eq(s.research.id, researchId), with: { companies: { orderBy: asc(s.researchCompanies.position) } } });
  if (!r) throw new HttpError(404, "Research not found");
  const active = await db.query.runs.findFirst({ where: and(eq(s.runs.researchId, researchId), inArray(s.runs.status, ACTIVE)), columns: { id: true } });
  if (active) throw new HttpError(409, "Research is already running");
  const areas = SCOPE_AREAS[r.scope];

  return db
    .transaction(async tx => {
      const [run] = await tx.insert(s.runs).values({ researchId, ...aiFor(opts) }).returning();
      const snaps = await tx
        .insert(s.snapshots)
        .values(r.companies.map((c, i) => ({ runId: run!.id, companyId: c.companyId, role: c.role, prefix: REF_PREFIXES[i]! })))
        .returning();
      await tx.insert(s.sourceRuns).values(snaps.flatMap(sn => areas.map(area => ({ snapshotId: sn.id, area }))));
      return run!.id;
    })
    .catch(err => {
      // runs_one_active: another request started a run first.
      if (isUniqueViolation(err)) throw new HttpError(409, "Research is already running");
      throw err;
    });
}

const researchWith = {
  target: true,
  companies: { with: { company: true }, orderBy: asc(s.researchCompanies.position) },
  runs: { orderBy: desc(s.runs.createdAt) },
} as const;

type ResearchRow = NonNullable<Awaited<ReturnType<typeof getResearchRow>>>;
const getResearchRow = (id: string) => db.query.research.findFirst({ where: eq(s.research.id, id), with: researchWith });

function toSummary(r: ResearchRow): ResearchSummary {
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

export async function listResearch(): Promise<ResearchSummary[]> {
  const { workspaceId } = await defaultWorkspace();
  const rows = await db.query.research.findMany({ where: eq(s.research.workspaceId, workspaceId), orderBy: desc(s.research.createdAt), limit: 200, with: researchWith });
  // One extra query for every target's favicon: the newest run per research whose snapshot found one.
  const runIds = rows.flatMap(r => r.runs.map(run => run.id));
  const icons = new Map<string, string>();
  if (runIds.length) {
    const snaps = await db
      .select({ runId: s.snapshots.runId, identity: s.snapshots.identity })
      .from(s.snapshots)
      .where(and(inArray(s.snapshots.runId, runIds), eq(s.snapshots.role, "target")));
    for (const sn of snaps) {
      const url = faviconOf(sn.identity);
      if (url) icons.set(sn.runId, url);
    }
  }
  return rows.map(r => {
    const summary = toSummary(r);
    const run = r.runs.find(x => icons.has(x.id));
    return { ...summary, target: { ...summary.target, faviconUrl: run ? icons.get(run.id)! : null } };
  });
}

export async function getResearch(id: string): Promise<ResearchDetail> {
  const r = await getResearchRow(id);
  if (!r) throw new HttpError(404, "Research not found");
  return { ...toSummary(r), runs: r.runs.map(runSummary) };
}

export async function deleteResearch(id: string): Promise<void> {
  const r = await db.query.research.findFirst({ where: eq(s.research.id, id), with: { runs: { columns: { status: true } } } });
  if (!r) throw new HttpError(404, "Research not found");
  if (r.runs.some(x => !TERMINAL.includes(x.status))) throw new HttpError(409, "Cancel the running research before deleting it");
  await db.delete(s.research).where(eq(s.research.id, id));
}
