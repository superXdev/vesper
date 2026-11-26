<script setup lang="ts">
// Competitor comparison (spec §15): matrix, then shared strategies, differentiators, gaps, outliers.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Finding } from '@vesper/core/types'
import EvidenceChips from '@/components/EvidenceChips.vue'
import SignalBar from '@/components/SignalBar.vue'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const cmp = computed(() => store.analysis!.comparison)
const solo = computed(() => cmp.value.companies.length < 2)
const groups = computed<{ title: string; hint: string; items: Finding[] }[]>(() => [
  { title: 'Shared strategies', hint: 'What everyone is doing', items: cmp.value.shared },
  { title: 'Differentiators', hint: 'What only one or two emphasize', items: cmp.value.differentiators },
  { title: 'Market gaps', hint: 'What nobody appears to own strongly', items: cmp.value.gaps },
  { title: 'Interesting outliers', hint: 'Unexpected strengths', items: cmp.value.outliers },
])
</script>

<template>
  <div v-if="solo" class="card p-6">
    <h2 class="font-medium text-ink">No competitors in this research</h2>
    <p class="mt-2 max-w-prose text-mist">Comparison needs at least one competitor. Start a new research with 2 to 4 competitors to see shared strategies, differentiators and market gaps.</p>
    <RouterLink to="/" class="btn-primary mt-4">Start a comparison</RouterLink>
  </div>

  <div v-else class="space-y-10">
    <section aria-labelledby="matrix">
      <h2 id="matrix" class="section-title">Market overview</h2>
      <div class="mt-4 overflow-x-auto rounded-card border border-line">
        <table class="w-full min-w-[36rem] text-left text-sm">
          <caption class="sr-only">Signal strength per channel and company</caption>
          <thead class="bg-dusk">
            <tr>
              <th scope="col" class="p-3 font-medium text-mist">Channel</th>
              <th v-for="c in cmp.companies" :key="c.domain" scope="col" class="p-3 font-medium" :class="c.role === 'target' ? 'text-ink' : 'text-mist'">{{ c.brand }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="row in cmp.matrix" :key="row.category">
              <th scope="row" class="p-3 font-normal text-ink">{{ row.label }}</th>
              <td v-for="cell in row.cells" :key="cell.domain" class="p-3"><SignalBar :signal="cell.signal" :strength="cell.strength" /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section aria-labelledby="pricing">
      <h2 id="pricing" class="section-title">Pricing position</h2>
      <ul class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="p in cmp.pricing" :key="p.domain" class="card p-4">
          <p class="text-sm text-fog">{{ p.brand }}</p>
          <p class="mt-1 text-ink">{{ p.model }}</p>
        </li>
      </ul>
      <p v-if="cmp.pricingPattern" class="mt-3 text-mist">Market pattern: {{ cmp.pricingPattern }}</p>
    </section>

    <div class="grid gap-8 md:grid-cols-2">
      <section v-for="g in groups" :key="g.title" :aria-label="g.title">
        <h2 class="font-display text-xl text-ink">{{ g.title }}</h2>
        <p class="text-sm text-fog">{{ g.hint }}</p>
        <ul v-if="g.items.length" class="mt-3 space-y-3">
          <li v-for="f in g.items" :key="f.title" class="card p-4">
            <p class="text-ink">{{ f.title }}</p>
            <p class="mt-1 text-sm text-mist">{{ f.detail }}</p>
            <div class="mt-2"><EvidenceChips :refs="f.evidenceRefs" :run-id="runId" :title="f.title" /></div>
          </li>
        </ul>
        <p v-else class="mt-3 text-sm text-mist">None found in the evidence collected.</p>
      </section>
    </div>
  </div>
</template>
