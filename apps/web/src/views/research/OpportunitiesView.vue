<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import OpportunityCard from '@/components/OpportunityCard.vue'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const opps = computed(() => store.analysis!.opportunities)
const solo = computed(() => store.analysis!.companies.length < 2)
</script>

<template>
  <h2 class="font-display text-2xl text-ink">Where the market is underserved</h2>
  <p class="mt-2 max-w-prose text-mist">Each opportunity comes from a pattern in the evidence. These are hypotheses to test, not guaranteed results.</p>
  <p v-if="solo && opps.length" class="mt-2 text-sm text-wax">No competitors in this research, so confidence is low. Add competitors to compare against real market patterns.</p>

  <div v-if="opps.length" class="mt-6 space-y-4">
    <OpportunityCard v-for="(o, n) in opps" :key="o.key" :opportunity="o" :run-id="runId" :rank="n + 1" :featured="n === 0" />
  </div>
  <div v-else class="card mt-6 p-6">
    <h3 class="font-medium text-ink">No evidence-backed opportunities</h3>
    <p class="mt-2 max-w-prose text-mist">Opportunities come from differences between companies. Start a research with 2 to 4 competitors to find them.</p>
    <RouterLink to="/" class="btn-primary mt-4">Research with competitors</RouterLink>
  </div>
</template>
