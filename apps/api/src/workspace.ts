// Experiments, monitoring and usage: workspace-level reads and writes.
import type { ExperimentDto, ExperimentStatus, ExperimentTask, MonitorEntry, Usage } from "@vesper/core";
import { db, defaultWorkspace, schema as s } from "@vesper/db";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { HttpError } from "./errors.js";
import { companyRef, iso } from "./mappers.js";

const experimentWith = {
  opportunity: { columns: { runId: true } },
  research: { columns: {}, with: { target: { columns: { domain: true, name: true } } } },
} as const;

type ExperimentRow = NonNullable<Awaited<ReturnType<typeof findExperiment>>>;
const findExperiment = (id: string) => db.query.experiments.findFirst({ where: eq(s.experiments.id, id), with: experimentWith });

function toDto(e: ExperimentRow): ExperimentDto {
  return {
    id: e.id,
    researchId: e.researchId,
    opportunityId: e.opportunityId,
    runId: e.opportunity?.runId ?? null,
    title: e.title,
    goal: e.goal,
    hypothesis: e.hypothesis,
    tasks: e.tasks,
    metrics: e.metrics,
    durationDays: e.durationDays,
    evidenceRefs: e.evidenceRefs,
    status: e.status,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    company: e.research?.target ?? null,
  };
}

/** Load an experiment that was just written, with its relations, as a DTO. */
async function dtoById(id: string): Promise<ExperimentDto> {
  const row = await findExperiment(id);
  if (!row) throw new HttpError(404, "Experiment not found");
  return toDto(row);
}

export async function listExperiments(researchId?: string): Promise<ExperimentDto[]> {
  const { workspaceId } = await defaultWorkspace();
  const rows = await db.query.experiments.findMany({
    where: researchId ? and(eq(s.experiments.workspaceId, workspaceId), eq(s.experiments.researchId, researchId)) : eq(s.experiments.workspaceId, workspaceId),
    orderBy: desc(s.experiments.createdAt),
    limit: 500,
    with: experimentWith,
  });
  return rows.map(toDto);
}

export async function getExperiment(id: string): Promise<ExperimentDto> {
  return dtoById(id);
}

/** Create an experiment from an opportunity's suggested plan. Idempotent per opportunity. */
export async function createFromOpportunity(opportunityId: string): Promise<ExperimentDto> {
  const opp = await db.query.opportunities.findFirst({ where: eq(s.opportunities.id, opportunityId), with: { run: true } });
  if (!opp) throw new HttpError(404, "Opportunity not found");
  const existing = await db.query.experiments.findFirst({ where: eq(s.experiments.opportunityId, opportunityId), with: experimentWith });
  if (existing) return toDto(existing);
  const { workspaceId } = await defaultWorkspace();
  const plan = opp.suggestedExperiment;
  const [row] = await db
    .insert(s.experiments)
    .values({
      workspaceId,
      researchId: opp.run.researchId,
      opportunityId,
      title: plan.title,
      goal: plan.goal,
      hypothesis: plan.hypothesis,
      tasks: plan.tasks.map(text => ({ text, done: false })),
      metrics: plan.metrics,
      durationDays: plan.durationDays,
      evidenceRefs: opp.evidenceRefs,
    })
    .returning({ id: s.experiments.id });
  return dtoById(row!.id);
}

export async function createExperiment(input: { title: string; goal: string; hypothesis: string; tasks?: string[]; metrics?: string[]; durationDays?: number; researchId?: string }): Promise<ExperimentDto> {
  const { workspaceId } = await defaultWorkspace();
  const [row] = await db
    .insert(s.experiments)
    .values({ workspaceId, researchId: input.researchId ?? null, title: input.title, goal: input.goal, hypothesis: input.hypothesis, tasks: (input.tasks ?? []).map(text => ({ text, done: false })), metrics: input.metrics ?? [], durationDays: input.durationDays ?? null })
    .returning({ id: s.experiments.id });
  return dtoById(row!.id);
}

export async function updateExperiment(id: string, patch: { title?: string; goal?: string; hypothesis?: string; status?: ExperimentStatus; tasks?: ExperimentTask[]; metrics?: string[]; durationDays?: number | null }): Promise<ExperimentDto> {
  const [row] = await db.update(s.experiments).set({ ...patch, updatedAt: new Date() }).where(eq(s.experiments.id, id)).returning({ id: s.experiments.id });
  if (!row) throw new HttpError(404, "Experiment not found");
  return dtoById(row.id);
}

export async function deleteExperiment(id: string): Promise<void> {
  const res = await db.delete(s.experiments).where(eq(s.experiments.id, id)).returning({ id: s.experiments.id });
  if (!res.length) throw new HttpError(404, "Experiment not found");
}

// ---- Monitoring ------------------------------------------------------------------------

export async function setWatched(companyId: string, watched: boolean): Promise<void> {
  const res = await db.update(s.companies).set({ watched }).where(eq(s.companies.id, companyId)).returning({ id: s.companies.id });
  if (!res.length) throw new HttpError(404, "Company not found");
}

/** Watched companies with material changes from their latest finished run that had a previous snapshot. */
export async function monitor(): Promise<MonitorEntry[]> {
  const { workspaceId } = await defaultWorkspace();
  const watched = await db.query.companies.findMany({ where: and(eq(s.companies.workspaceId, workspaceId), eq(s.companies.watched, true)), orderBy: s.companies.name });
  if (!watched.length) return [];
  const ids = watched.map(c => c.id);
  // Newest snapshot and newest research per company: one query each.
  const [snaps, researches] = await Promise.all([
    db
      .selectDistinctOn([s.snapshots.companyId], { companyId: s.snapshots.companyId, finishedAt: s.snapshots.finishedAt, run: s.runs })
      .from(s.snapshots)
      .innerJoin(s.runs, eq(s.snapshots.runId, s.runs.id))
      .where(inArray(s.snapshots.companyId, ids))
      .orderBy(s.snapshots.companyId, desc(s.snapshots.createdAt)),
    db
      .selectDistinctOn([s.research.targetCompanyId], { companyId: s.research.targetCompanyId, id: s.research.id })
      .from(s.research)
      .where(inArray(s.research.targetCompanyId, ids))
      .orderBy(s.research.targetCompanyId, desc(s.research.createdAt)),
  ]);
  const snapBy = new Map(snaps.map(x => [x.companyId, x]));
  const researchBy = new Map(researches.map(x => [x.companyId, x.id]));
  return watched.map(c => {
    const snap = snapBy.get(c.id);
    const analysis = snap?.run.analysis;
    return {
      company: companyRef(c),
      researchId: researchBy.get(c.id) ?? snap?.run.researchId ?? null,
      lastCheckedAt: iso(snap?.finishedAt),
      runStatus: snap?.run.status ?? null,
      // Only material changes reach the watchlist (spec §27: no notification spam).
      changes: (analysis?.changes ?? []).filter(x => x.domain === c.domain && x.material),
      hasPrevious: Boolean(analysis?.hasPrevious),
    };
  });
}

export async function usage(): Promise<Usage> {
  const { workspaceId } = await defaultWorkspace();
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const [[runs], [snaps], [companies], [exps]] = await Promise.all([
    db
      .select({ n: count() })
      .from(s.runs)
      .innerJoin(s.research, eq(s.runs.researchId, s.research.id))
      .where(and(eq(s.research.workspaceId, workspaceId), gte(s.runs.createdAt, start))),
    db
      .select({ n: count(), credits: sql<number>`coalesce(sum(${s.snapshots.credits}), 0)` })
      .from(s.snapshots)
      .innerJoin(s.runs, eq(s.snapshots.runId, s.runs.id))
      .innerJoin(s.research, eq(s.runs.researchId, s.research.id))
      .where(and(eq(s.research.workspaceId, workspaceId), gte(s.snapshots.createdAt, start))),
    db.select({ n: count() }).from(s.companies).where(eq(s.companies.workspaceId, workspaceId)),
    db.select({ n: count() }).from(s.experiments).where(eq(s.experiments.workspaceId, workspaceId)),
  ]);
  return {
    month: start.toISOString().slice(0, 7),
    runs: runs?.n ?? 0,
    companiesResearched: snaps?.n ?? 0,
    scrapeCreatorsCredits: Number(snaps?.credits ?? 0),
    savedCompanies: companies?.n ?? 0,
    experiments: exps?.n ?? 0,
  };
}
