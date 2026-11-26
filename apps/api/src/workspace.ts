// Experiments, monitoring and usage: workspace-level reads and writes.
import type { Analysis, ExperimentDto, ExperimentStatus, ExperimentTask, MonitorEntry, Opportunity, Usage } from "@vesper/core";
import { db, defaultWorkspace, schema as s } from "@vesper/db";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { HttpError } from "./repo.js";

type ExperimentRow = typeof s.experiments.$inferSelect;

async function toDto(e: ExperimentRow): Promise<ExperimentDto> {
  let company: ExperimentDto["company"] = null;
  const opp = e.opportunityId ? await db.query.opportunities.findFirst({ where: eq(s.opportunities.id, e.opportunityId), columns: { runId: true } }) : null;
  if (e.researchId) {
    const r = await db.query.research.findFirst({ where: eq(s.research.id, e.researchId), with: { target: true } });
    if (r) company = { domain: r.target.domain, name: r.target.name };
  }
  return {
    id: e.id,
    researchId: e.researchId,
    opportunityId: e.opportunityId,
    runId: opp?.runId ?? null,
    title: e.title,
    goal: e.goal,
    hypothesis: e.hypothesis,
    tasks: e.tasks as ExperimentTask[],
    metrics: e.metrics as string[],
    durationDays: e.durationDays,
    evidenceRefs: e.evidenceRefs,
    status: e.status,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    company,
  };
}

export async function listExperiments(researchId?: string): Promise<ExperimentDto[]> {
  const { workspaceId } = await defaultWorkspace();
  const rows = await db.query.experiments.findMany({
    where: researchId ? and(eq(s.experiments.workspaceId, workspaceId), eq(s.experiments.researchId, researchId)) : eq(s.experiments.workspaceId, workspaceId),
    orderBy: desc(s.experiments.createdAt),
    limit: 500,
  });
  return Promise.all(rows.map(toDto));
}

export async function getExperiment(id: string): Promise<ExperimentDto> {
  const row = await db.query.experiments.findFirst({ where: eq(s.experiments.id, id) });
  if (!row) throw new HttpError(404, "Experiment not found");
  return toDto(row);
}

/** Create an experiment from an opportunity's suggested plan. Idempotent per opportunity. */
export async function createFromOpportunity(opportunityId: string): Promise<ExperimentDto> {
  const opp = await db.query.opportunities.findFirst({ where: eq(s.opportunities.id, opportunityId), with: { run: true } });
  if (!opp) throw new HttpError(404, "Opportunity not found");
  const existing = await db.query.experiments.findFirst({ where: eq(s.experiments.opportunityId, opportunityId) });
  if (existing) return toDto(existing);
  const { workspaceId } = await defaultWorkspace();
  const plan = opp.suggestedExperiment as Opportunity["suggestedExperiment"];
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
    .returning();
  return toDto(row!);
}

export async function createExperiment(input: { title: string; goal: string; hypothesis: string; tasks?: string[]; metrics?: string[]; durationDays?: number; researchId?: string }): Promise<ExperimentDto> {
  const { workspaceId } = await defaultWorkspace();
  const [row] = await db
    .insert(s.experiments)
    .values({ workspaceId, researchId: input.researchId ?? null, title: input.title, goal: input.goal, hypothesis: input.hypothesis, tasks: (input.tasks ?? []).map(text => ({ text, done: false })), metrics: input.metrics ?? [], durationDays: input.durationDays ?? null })
    .returning();
  return toDto(row!);
}

export async function updateExperiment(id: string, patch: { title?: string; goal?: string; hypothesis?: string; status?: ExperimentStatus; tasks?: ExperimentTask[]; metrics?: string[]; durationDays?: number | null }): Promise<ExperimentDto> {
  const [row] = await db.update(s.experiments).set({ ...patch, updatedAt: new Date() }).where(eq(s.experiments.id, id)).returning();
  if (!row) throw new HttpError(404, "Experiment not found");
  return toDto(row);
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
  return Promise.all(
    watched.map(async c => {
      const snap = await db.query.snapshots.findFirst({ where: eq(s.snapshots.companyId, c.id), orderBy: desc(s.snapshots.createdAt), with: { run: true } });
      const analysis = snap?.run.analysis as Analysis | null | undefined;
      const research = await db.query.research.findFirst({ where: eq(s.research.targetCompanyId, c.id), orderBy: desc(s.research.createdAt) });
      return {
        company: { id: c.id, domain: c.domain, name: c.name, description: c.description, logoUrl: c.logoUrl, watched: c.watched },
        researchId: research?.id ?? snap?.run.researchId ?? null,
        lastCheckedAt: snap?.finishedAt?.toISOString() ?? null,
        runStatus: snap?.run.status ?? null,
        // Only material changes reach the watchlist (spec §27: no notification spam).
        changes: (analysis?.changes ?? []).filter(x => x.domain === c.domain && x.material),
        hasPrevious: Boolean(analysis?.hasPrevious),
      };
    }),
  );
}

export async function usage(): Promise<Usage> {
  const { workspaceId } = await defaultWorkspace();
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const [runs] = await db
    .select({ n: count() })
    .from(s.runs)
    .innerJoin(s.research, eq(s.runs.researchId, s.research.id))
    .where(and(eq(s.research.workspaceId, workspaceId), gte(s.runs.createdAt, start)));
  const [snaps] = await db
    .select({ n: count(), credits: sql<number>`coalesce(sum(${s.snapshots.credits}), 0)` })
    .from(s.snapshots)
    .innerJoin(s.runs, eq(s.snapshots.runId, s.runs.id))
    .innerJoin(s.research, eq(s.runs.researchId, s.research.id))
    .where(and(eq(s.research.workspaceId, workspaceId), gte(s.snapshots.createdAt, start)));
  const [companies] = await db.select({ n: count() }).from(s.companies).where(eq(s.companies.workspaceId, workspaceId));
  const [exps] = await db.select({ n: count() }).from(s.experiments).where(eq(s.experiments.workspaceId, workspaceId));
  return {
    month: start.toISOString().slice(0, 7),
    runs: runs?.n ?? 0,
    companiesResearched: snaps?.n ?? 0,
    scrapeCreatorsCredits: Number(snaps?.credits ?? 0),
    savedCompanies: companies?.n ?? 0,
    experiments: exps?.n ?? 0,
  };
}
