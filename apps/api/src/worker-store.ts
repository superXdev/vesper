// Database writes and reads used only by the worker while it processes a run.
import type { Analysis, AreaResult, CompanyInput, Discovered, EvidenceInput, RunStatus } from "@vesper/core";
import { db, schema as s } from "@vesper/db";
import { and, asc, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { toEvidenceInput } from "./mappers.js";

export async function runForWorker(runId: string) {
  return db.query.runs.findFirst({
    where: eq(s.runs.id, runId),
    with: { research: true, snapshots: { with: { company: true, sourceRuns: true }, orderBy: asc(s.snapshots.prefix) } },
  });
}
export type WorkerRun = NonNullable<Awaited<ReturnType<typeof runForWorker>>>;
export type WorkerSnapshot = WorkerRun["snapshots"][number];

/** Highest ref sequence stored for a snapshot, so a resumed collection numbers after it. */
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

/** Evidence ordered by ref sequence (refs within one snapshot share a prefix). */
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
  return { capturedAt: prev.createdAt.toISOString(), evidence: await snapshotEvidence(prev.id), scorecard: prev.scorecard ?? [] };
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
