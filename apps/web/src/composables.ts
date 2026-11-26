import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { CompanyProfile } from '@vesper/core/types'
import { useResearchStore } from '@/stores/research'

/** The company selected with ?company=, defaulting to the target. */
export function useSelectedCompany() {
  const route = useRoute()
  const store = useResearchStore()
  const companies = computed<CompanyProfile[]>(() => store.analysis?.companies ?? [])
  const selected = computed(() => companies.value.find(c => c.domain === route.query.company) ?? companies.value[0] ?? null)
  return { companies, selected }
}
