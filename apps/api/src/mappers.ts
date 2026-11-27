// Row → DTO conversions shared by the read paths.
import type { CompanyIdentity, CompanyRef, EvidenceInput, LogoCandidate, RunSummary } from "@vesper/core";
import type { schema as s } from "@vesper/db";

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** The icon the site declares for itself: SVG first, then the largest apple-touch-icon or link rel=icon. */
export function faviconOf(identity: CompanyIdentity | null | undefined): string | null {
  const score = (l: LogoCandidate) => (/\.svg(\?|$)/i.test(l.url) ? 1000 : (l.size ?? (l.source === "apple-touch-icon" ? 180 : 32)));
  const icons = (identity?.logos ?? []).filter(l => l.source === "apple-touch-icon" || l.source === "icon");
  return icons.sort((a, b) => score(b) - score(a))[0]?.url ?? null;
}

export const companyRef = (c: typeof s.companies.$inferSelect): CompanyRef => ({ id: c.id, domain: c.domain, name: c.name, description: c.description, logoUrl: c.logoUrl, watched: c.watched });

export const runSummary = (r: typeof s.runs.$inferSelect): RunSummary => ({
  id: r.id,
  researchId: r.researchId,
  status: r.status,
  aiProvider: r.aiProvider,
  generatedBy: r.analysis?.generatedBy,
  createdAt: r.createdAt.toISOString(),
  finishedAt: iso(r.finishedAt),
});

export const toEvidenceInput = (e: typeof s.evidence.$inferSelect): EvidenceInput => ({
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
