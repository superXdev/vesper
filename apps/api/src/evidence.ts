// Evidence and content reads for one run.
import { compareRefs, type CompanyContent, type ContentItem, type EvidenceItem } from "@vesper/core";
import { db, schema as s } from "@vesper/db";
import { and, asc, eq, inArray } from "drizzle-orm";
import { HttpError } from "./errors.js";
import { toEvidenceInput } from "./mappers.js";

export const EVIDENCE_LIMIT = 500;

export interface EvidenceFilter {
  refs?: string[];
  area?: string;
  domain?: string;
}

/** Evidence of one run, sorted by ref. `truncated` is true when more than EVIDENCE_LIMIT rows matched. */
export async function runEvidence(runId: string, filter: EvidenceFilter = {}): Promise<{ items: EvidenceItem[]; truncated: boolean }> {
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
    .limit(EVIDENCE_LIMIT + 1);
  const now = Date.now();
  const items = rows.slice(0, EVIDENCE_LIMIT).map(({ e, domain, name, brand }): EvidenceItem => {
    const { id: _id, ...rest } = toEvidenceInput(e);
    return {
      ...rest,
      ref: e.ref,
      domain,
      brand: brand ?? name,
      ageDays: Math.max(0, Math.floor((now - e.observedAt.getTime()) / 86_400_000)),
    };
  });
  return { items: items.sort((a, b) => compareRefs(a.ref, b.ref)), truncated: rows.length > EVIDENCE_LIMIT };
}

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
    items: (sn.content ?? [])
      .filter(c => SOCIAL_PLATFORMS.has(c.platform) && (c.kind === "video" || c.kind === "post"))
      .sort((a, b) => metric(b.metrics?.views) - metric(a.metrics?.views) || metric(b.metrics?.likes) - metric(a.metrics?.likes) || (b.date ?? "").localeCompare(a.date ?? "")),
  }));
}
