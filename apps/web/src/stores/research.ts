// One research at a time: its detail, the run being viewed, and live progress while it runs.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { TERMINAL, type Analysis, type ResearchDetail, type RunDetail, type RunEvent } from '@vesper/core/types'
import { api, watchRun } from '@/api'

export const useResearchStore = defineStore('research', () => {
  const research = ref<ResearchDetail | null>(null)
  const run = ref<RunDetail | null>(null)
  /** Last finished run, shown while a new run is in progress. */
  const previous = ref<RunDetail | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const messages = ref<string[]>([])
  let stop: (() => void) | null = null

  const running = computed(() => Boolean(run.value && !TERMINAL.includes(run.value.status)))
  /** The run whose results are on screen: the current one, or the previous one while a new run works. */
  const shownRun = computed<RunDetail | null>(() => (run.value?.analysis ? run.value : running.value && previous.value?.analysis ? previous.value : null))
  const analysis = computed<Analysis | null>(() => shownRun.value?.analysis ?? null)
  const target = computed(() => analysis.value?.companies.find(c => c.role === 'target') ?? null)

  function close() {
    stop?.()
    stop = null
  }

  function apply(e: RunEvent) {
    if (!run.value) return
    if (e.type === 'area') {
      const company = run.value.progress.find(p => p.companyId === e.companyId)
      const area = company?.areas.find(a => a.area === e.area)
      if (area) {
        area.status = e.status
        area.reason = e.reason
        if (e.status !== 'running') area.evidenceCount = e.evidenceCount
      }
      if (company && company.status === 'pending') company.status = 'running'
      run.value.sourcesChecked = run.value.progress.reduce((n, p) => n + p.areas.reduce((m, a) => m + a.evidenceCount, 0), 0)
    } else if (e.type === 'status') {
      run.value.status = e.status
      if (e.message) messages.value.push(e.message)
    } else if (e.type === 'message') {
      messages.value.push(e.message)
    } else if (e.type === 'done') {
      void reloadRun()
    }
  }

  function follow(runId: string) {
    close()
    stop = watchRun(runId, {
      onSnapshot: snap => {
        run.value = snap
      },
      onEvent: apply,
    })
  }

  async function reloadRun() {
    if (!research.value) return
    const [r, detail] = await Promise.all([api.getResearch(research.value.id), run.value ? api.getRun(run.value.id) : null])
    research.value = r
    if (detail) run.value = detail
  }

  /** Load a research and its latest run; follow progress if it's still running. */
  async function load(id: string, runId?: string) {
    if (research.value?.id === id && !runId && run.value) return
    close()
    loading.value = true
    error.value = null
    messages.value = []
    try {
      research.value = await api.getResearch(id)
      const pick = runId ?? research.value.runs.find(r => r.status === 'completed' || r.status === 'partial')?.id ?? research.value.runs[0]?.id
      // A newer run in progress takes priority so the user sees it working.
      const latest = research.value.runs[0]
      const chosen = !runId && latest && !TERMINAL.includes(latest.status) ? latest.id : pick
      run.value = chosen ? await api.getRun(chosen) : null
      previous.value = null
      if (run.value && !TERMINAL.includes(run.value.status)) {
        const earlier = research.value.runs.find(r => r.id !== run.value!.id && (r.status === 'completed' || r.status === 'partial'))
        if (earlier) previous.value = await api.getRun(earlier.id)
        follow(run.value.id)
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err)
      research.value = null
      run.value = null
    } finally {
      loading.value = false
    }
  }

  async function refresh() {
    if (!research.value) return
    const { runId } = await api.refresh(research.value.id)
    if (run.value?.analysis) previous.value = run.value
    research.value = await api.getResearch(research.value.id)
    messages.value = []
    run.value = await api.getRun(runId)
    follow(runId)
  }

  async function cancel() {
    if (!run.value) return
    await api.cancelRun(run.value.id)
    close()
    await reloadRun()
  }

  return { research, run, previous, shownRun, loading, error, messages, analysis, running, target, load, refresh, cancel, close, reloadRun }
})
