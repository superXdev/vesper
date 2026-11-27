// Run reads and status changes made by the API.
import { ACTIVE, AREA_LABELS, AREAS, FINISHED_OK, type Area, type RunDetail, type RunStatus } from "@vesper/core";
import { db, schema as s } from "@vesper/db";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { HttpError } from "./errors.js";
import { faviconOf, iso, runSummary } from "./mappers.js";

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
  const byArea = new Map(counts.map(c => [`${c.snapshotId}:${c.area}`, c.n]));
  return {
    ...runSummary(run),
    error: run.error,
    startedAt: iso(run.startedAt),
    analysis: run.analysis ?? null,
    sourcesChecked: counts.reduce((t, c) => t + c.n, 0),
    progress: run.snapshots.map(sn => ({
      companyId: sn.companyId,
      domain: sn.company.domain,
      brand: sn.brand ?? sn.company.name,
      role: sn.role,
      prefix: sn.prefix,
      status: sn.status,
      logoUrl: sn.identity?.logo ?? sn.company.logoUrl,
      faviconUrl: faviconOf(sn.identity),
      areas: [...sn.sourceRuns]
        .sort((a, b) => AREAS.indexOf(a.area as Area) - AREAS.indexOf(b.area as Area))
        .map(sr => ({ area: sr.area, label: AREA_LABELS[sr.area] ?? sr.area, status: sr.status, reason: sr.reason, evidenceCount: byArea.get(`${sn.id}:${sr.area}`) ?? 0 })),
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
    .where(and(eq(s.runs.id, runId), inArray(s.runs.status, ACTIVE)))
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

/** The newest run of a research; with finishedOnly, the newest one that has a usable analysis. */
export async function latestRunFor(researchId: string, finishedOnly = false) {
  return db.query.runs.findFirst({
    where: finishedOnly ? and(eq(s.runs.researchId, researchId), inArray(s.runs.status, FINISHED_OK)) : eq(s.runs.researchId, researchId),
    orderBy: desc(s.runs.createdAt),
  });
}
