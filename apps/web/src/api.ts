// Typed API client. All shapes come from @vesper/core/types so web, CLI and MCP agree.
import type {
  CompanyContent,
  CompetitorSuggestions,
  EvidenceItem,
  ExperimentDto,
  ExperimentStatus,
  ExperimentTask,
  MonitorEntry,
  ProviderInfo,
  ResearchDetail,
  ResearchSummary,
  RunDetail,
  RunEvent,
  Scope,
  Usage,
} from '@vesper/core/types'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: init.body ? { 'content-type': 'application/json', ...init.headers } : init.headers,
    })
  } catch {
    throw new ApiError(0, 'Could not reach the Vesper API. Check that it is running (pnpm dev).')
  }
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string } | null)?.error ?? `Request failed (${res.status})`)
  return body as T
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })

export interface ProvidersResponse {
  default: string
  providers: ProviderInfo[]
  scrapeCreators: boolean
}

export const api = {
  providers: () => request<ProvidersResponse>('/providers'),
  usage: () => request<Usage>('/usage'),

  listResearch: () => request<ResearchSummary[]>('/research'),
  getResearch: (id: string) => request<ResearchDetail>(`/research/${id}`),
  createResearch: (body: { target: string; competitors: string[]; scope: Scope; aiProvider?: string }) =>
    request<{ researchId: string; runId: string }>('/research', json('POST', body)),
  suggestCompetitors: (body: { target: string; aiProvider?: string }, signal?: AbortSignal) =>
    request<CompetitorSuggestions>('/competitors/suggest', { ...json('POST', body), signal }),
  refresh: (id: string, aiProvider?: string) => request<{ runId: string }>(`/research/${id}/refresh`, json('POST', aiProvider ? { aiProvider } : {})),
  deleteResearch: (id: string) => request<void>(`/research/${id}`, { method: 'DELETE' }),
  exportUrl: (id: string, format: 'md' | 'json', detail: 'brief' | 'detailed' = 'brief') => `/api/research/${id}/export?format=${format}&detail=${detail}`,

  getRun: (id: string) => request<RunDetail>(`/runs/${id}`),
  cancelRun: (id: string) => request<{ cancelled: boolean }>(`/runs/${id}/cancel`, json('POST')),
  evidence: (runId: string, refs: string[]) => request<EvidenceItem[]>(`/runs/${runId}/evidence?refs=${encodeURIComponent(refs.join(','))}`),
  content: (runId: string) => request<CompanyContent[]>(`/runs/${runId}/content`),

  experiments: (researchId?: string) => request<ExperimentDto[]>(`/experiments${researchId ? `?research=${researchId}` : ''}`),
  experimentFromOpportunity: (opportunityId: string) => request<ExperimentDto>(`/opportunities/${opportunityId}/experiment`, json('POST')),
  updateExperiment: (id: string, patch: { status?: ExperimentStatus; tasks?: ExperimentTask[]; title?: string }) =>
    request<ExperimentDto>(`/experiments/${id}`, json('PATCH', patch)),
  deleteExperiment: (id: string) => request<void>(`/experiments/${id}`, { method: 'DELETE' }),

  monitor: () => request<MonitorEntry[]>('/monitor'),
  watch: (companyId: string, watched: boolean) => request<{ ok: true }>(`/companies/${companyId}/watch`, json('PUT', { watched })),
}

/**
 * Live run progress over SSE. Calls onSnapshot with the full run first, then onEvent per change.
 * Returns a close function. EventSource reconnects on its own after network drops.
 */
export function watchRun(runId: string, handlers: { onSnapshot: (run: RunDetail) => void; onEvent: (e: RunEvent) => void; onError?: () => void }): () => void {
  const es = new EventSource(`/api/runs/${runId}/events`)
  es.addEventListener('snapshot', e => handlers.onSnapshot(JSON.parse((e as MessageEvent).data)))
  for (const type of ['area', 'status', 'message', 'done'] as const)
    es.addEventListener(type, e => {
      const event = JSON.parse((e as MessageEvent).data) as RunEvent
      handlers.onEvent(event)
      if (event.type === 'done') es.close()
    })
  es.onerror = () => handlers.onError?.()
  return () => es.close()
}
