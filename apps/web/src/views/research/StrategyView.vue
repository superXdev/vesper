<script setup lang="ts">
// Strategy (spec §20): a concise narrative of how they appear to win customers, each line traceable.
import { computed } from 'vue'
import CompanyTabs from '@/components/CompanyTabs.vue'
import EvidenceChips from '@/components/EvidenceChips.vue'
import InsightCard from '@/components/InsightCard.vue'
import { useSelectedCompany } from '@/composables'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const { companies, selected } = useSelectedCompany()
const insights = computed(() => store.analysis!.insights.filter(i => i.domain === selected.value?.domain || (!i.domain && selected.value?.role === 'target')))
const timeline = computed(() => [...(selected.value?.timeline ?? [])].reverse())
</script>

<template>
  <div v-if="selected" class="space-y-10">
    <CompanyTabs :companies="companies" />

    <section aria-labelledby="how">
      <h2 id="how" class="font-display text-2xl text-ink">How {{ selected.brand }} appears to grow</h2>
      <template v-if="selected.strategy.pillars.length">
        <p class="mt-3 text-mist">Their public strategy appears centered on:</p>
        <ol class="mt-3 list-decimal space-y-3 pl-6">
          <li v-for="p in selected.strategy.pillars" :key="p.text" class="pl-1 text-ink">
            {{ p.text }} <EvidenceChips :refs="p.evidenceRefs" :run-id="runId" :title="p.text" />
          </li>
        </ol>
      </template>
      <p v-else class="mt-3 text-mist">Not enough public evidence to describe a strategy for {{ selected.brand }}.</p>
      <dl class="mt-6 grid gap-4 sm:grid-cols-2">
        <div v-if="selected.strategy.strongest" class="card p-4">
          <dt class="text-sm text-fog">Strongest signal</dt>
          <dd class="mt-1 text-ink">{{ selected.strategy.strongest.text }}</dd>
        </div>
        <div v-if="selected.strategy.weakness" class="card p-4">
          <dt class="text-sm text-fog">Potential weakness</dt>
          <dd class="mt-1 text-ink">{{ selected.strategy.weakness.text }}</dd>
        </div>
      </dl>
    </section>

    <section aria-labelledby="insights">
      <h2 id="insights" class="section-title">Insights</h2>
      <div v-if="insights.length" class="mt-4 grid gap-4 md:grid-cols-2">
        <InsightCard v-for="i in insights" :key="i.key" :insight="i" :run-id="runId" />
      </div>
      <p v-else class="mt-3 text-mist">No insights for {{ selected.brand }} met the evidence bar.</p>
    </section>

    <section v-if="timeline.length" aria-labelledby="timeline">
      <h2 id="timeline" class="section-title">Positioning timeline</h2>
      <p class="mt-1 text-sm text-fog">From archived homepages. Only messaging changes are shown.</p>
      <ol class="mt-4 space-y-4 border-l border-line pl-5">
        <li v-for="t in timeline" :key="t.date + t.title">
          <p class="text-sm text-fog">{{ t.date }}</p>
          <p class="text-ink">{{ t.title }}</p>
          <p v-if="t.detail" class="mt-1 text-sm text-mist">{{ t.detail }}</p>
        </li>
      </ol>
    </section>
  </div>
</template>
