<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import OpportunityCard from '@/components/OpportunityCard.vue'
import StateBlock from '@/components/StateBlock.vue'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const opps = computed(() => store.analysis!.opportunities)
const solo = computed(() => store.analysis!.companies.length < 2)
</script>

<template>
  <div>
    <header class="rise">
      <h2 class="font-display text-3xl text-ink">Where the market is underserved</h2>
      <p class="mt-2 max-w-prose text-mist">Each opportunity comes from a pattern in the evidence. These are hypotheses to test, not guaranteed results.</p>
      <p v-if="solo && opps.length" class="mt-2 text-sm text-wax">No competitors in this research, so confidence is low. Add competitors to compare against real market patterns.</p>
    </header>

    <div v-if="opps.length" class="mt-8 space-y-4">
      <OpportunityCard v-for="(o, n) in opps" :key="o.key" :opportunity="o" :run-id="runId" :rank="n + 1" :featured="n === 0" />
    </div>
    <StateBlock
      v-else
      class="mt-8"
      kind="empty"
      title="No evidence-backed opportunities"
      detail="Opportunities come from differences between companies. Start a research with 2 to 4 competitors to find them."
    >
      <RouterLink to="/" class="btn-primary">Research with competitors</RouterLink>
    </StateBlock>
  </div>
</template>
