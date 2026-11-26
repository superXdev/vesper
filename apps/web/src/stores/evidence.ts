// The evidence drawer: Level 3 of progressive disclosure (spec §11).
import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { EvidenceItem } from '@vesper/core/types'
import { api } from '@/api'

export const useEvidenceStore = defineStore('evidence', () => {
  const open = ref(false)
  const title = ref('')
  const items = ref<EvidenceItem[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  let returnFocus: HTMLElement | null = null

  async function show(runId: string, refs: string[], heading: string) {
    returnFocus = document.activeElement as HTMLElement | null
    open.value = true
    title.value = heading
    items.value = []
    error.value = null
    loading.value = true
    try {
      items.value = await api.evidence(runId, refs)
      if (!items.value.length) error.value = 'The evidence for this item is no longer available. Refresh the research to collect it again.'
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err)
    } finally {
      loading.value = false
    }
  }

  function hide() {
    open.value = false
    returnFocus?.focus()
    returnFocus = null
  }

  return { open, title, items, loading, error, show, hide }
})
