// HTTP client for the Vesper API. The CLI and MCP server never analyze anything themselves.
import type { EvidenceItem, ExperimentDto, MonitorEntry, ResearchDetail, ResearchSummary, RunDetail, Scope } from "@vesper/core/types";
import { TERMINAL } from "@vesper/core/types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const apiUrl = () => (process.env.VESPER_API_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/$/, "");

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/api${path}`, {
      ...init,
      headers: init.body ? { "content-type": "application/json" } : undefined,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new ApiError(0, `Could not reach the Vesper API at ${apiUrl()}. Start it with "pnpm dev" or set VESPER_API_URL.`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // non-JSON body (Markdown export)
  }
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string })?.error ?? `HTTP ${res.status}`);
  return body as T;
}

const post = (body?: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body ?? {}) });

/** "https://www.Stripe.com/pricing" → "stripe.com". Validation happens server-side. */
export function normalizeDomain(input: string): string {
  const raw = input.trim().toLowerCase();
  try {
    return new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

export const client = {
  listResearch: () => request<ResearchSummary[]>("/research"),
  getResearch: (id: string) => request<ResearchDetail>(`/research/${id}`),
  createResearch: (body: { target: string; competitors?: string[]; scope?: Scope; aiProvider?: string; aiModel?: string }) =>
    request<{ researchId: string; runId: string }>("/research", post(body)),
  refresh: (id: string, aiProvider?: string) => request<{ runId: string }>(`/research/${id}/refresh`, post(aiProvider ? { aiProvider } : {})),
  getRun: (id: string) => request<RunDetail>(`/runs/${id}`),
  evidence: (runId: string, refs: string[]) => request<EvidenceItem[]>(`/runs/${runId}/evidence?refs=${encodeURIComponent(refs.join(","))}`),
  export: (id: string, format: "md" | "json", detail: "brief" | "detailed") => request<unknown>(`/research/${id}/export?format=${format}&detail=${detail}`),
  experiments: () => request<ExperimentDto[]>("/experiments"),
  monitor: () => request<MonitorEntry[]>("/monitor"),
  watch: (companyId: string, watched: boolean) => request<{ ok: true }>(`/companies/${companyId}/watch`, { method: "PUT", body: JSON.stringify({ watched }) }),
};

/** Latest research whose target is this domain, or one with this id. */
export async function findResearch(domainOrId: string): Promise<ResearchSummary | null> {
  const all = await client.listResearch();
  if (/^[0-9a-f-]{36}$/i.test(domainOrId)) return all.find(r => r.id === domainOrId) ?? null;
  const d = normalizeDomain(domainOrId);
  return all.find(r => r.target.domain === d || r.target.domain.endsWith(`.${d}`)) ?? null;
}

/** The latest finished run of a research (completed or partial). */
export async function latestFinishedRun(r: ResearchSummary): Promise<RunDetail | null> {
  const detail = await client.getResearch(r.id);
  const run = detail.runs.find(x => x.status === "completed" || x.status === "partial");
  return run ? client.getRun(run.id) : null;
}

/** Poll until the run finishes. onProgress receives each new snapshot. */
export async function waitForRun(runId: string, onProgress?: (run: RunDetail) => void, timeoutMs = 15 * 60_000): Promise<RunDetail> {
  const start = Date.now();
  for (;;) {
    const run = await client.getRun(runId);
    onProgress?.(run);
    if (TERMINAL.includes(run.status)) return run;
    if (Date.now() - start > timeoutMs) throw new Error(`Research is still running after ${Math.round(timeoutMs / 60_000)} minutes. Check later with "vesper show".`);
    await new Promise(r => setTimeout(r, 2000));
  }
}
