<script setup lang="ts">
// Competitor comparison (spec §15): matrix, then shared strategies, differentiators, gaps, outliers.
// Market gaps carry the pumpkin edge: they are where opportunities come from.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Finding } from '@vesper/core/types'
import EvidenceChips from '@/components/EvidenceChips.vue'
import SignalBar from '@/components/SignalBar.vue'
import StateBlock from '@/components/StateBlock.vue'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const cmp = computed(() => store.analysis!.comparison)
const solo = computed(() => cmp.value.companies.length < 2)
const groups = computed<{ title: string; hint: string; items: Finding[]; gap?: boolean }[]>(() => [
  { title: 'Market gaps', hint: 'What nobody appears to own strongly', items: cmp.value.gaps, gap: true },
  { title: 'Differentiators', hint: 'What only one or two emphasize', items: cmp.value.differentiators },
  { title: 'Shared strategies', hint: 'What everyone is doing', items: cmp.value.shared },
  { title: 'Interesting outliers', hint: 'Unexpected strengths', items: cmp.value.outliers },
])
</script>

<template>
  <div>
    <StateBlock
      v-if="solo"
      kind="empty"
      title="No competitors in this research"
      detail="Comparison needs at least one competitor. Start a new research with 2 to 4 competitors to see shared strategies, differentiators and market gaps."
    >
      <RouterLink to="/" class="btn-primary">Start a comparison</RouterLink>
    </StateBlock>

    <div v-else class="space-y-12">
      <section aria-labelledby="matrix" class="rise">
        <h2 id="matrix" class="font-display text-2xl text-ink">Market overview</h2>
        <p class="mt-1 text-sm text-fog">Signal strength per channel, from public evidence. Not traffic or spend.</p>
        <div class="mt-4 overflow-x-auto rounded-card border border-line bg-dusk">
          <table class="w-full min-w-[36rem] text-left text-sm">
            <caption class="sr-only">Signal strength per channel and company</caption>
            <thead>
              <tr class="border-b border-line">
                <th scope="col" class="p-3 font-medium text-mist">Channel</th>
                <th v-for="c in cmp.companies" :key="c.domain" scope="col" class="p-3 font-medium" :class="c.role === 'target' ? 'text-pumpkin' : 'text-mist'">{{ c.brand }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="row in cmp.matrix" :key="row.category" class="transition-colors duration-150 hover:bg-twilight/60">
                <th scope="row" class="p-3 font-normal text-ink">{{ row.label }}</th>
                <td v-for="cell in row.cells" :key="cell.domain" class="p-3"><SignalBar :signal="cell.signal" :strength="cell.strength" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="pricing" class="rise" style="--i: 1">
        <h2 id="pricing" class="section-title">Pricing position</h2>
        <ul class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="p in cmp.pricing" :key="p.domain" class="card p-4">
            <p class="eyebrow">{{ p.brand }}</p>
            <p class="mt-1 text-ink">{{ p.model }}</p>
          </li>
        </ul>
        <p v-if="cmp.pricingPattern" class="mt-3 text-mist">Market pattern: {{ cmp.pricingPattern }}</p>
      </section>

      <div class="grid gap-x-8 gap-y-12 md:grid-cols-2">
        <section v-for="(g, n) in groups" :key="g.title" :aria-label="g.title" class="rise" :style="{ '--i': n + 2 }">
          <h2 class="font-display text-xl" :class="g.gap ? 'text-pumpkin' : 'text-ink'">{{ g.title }}</h2>
          <p class="text-sm text-fog">{{ g.hint }}</p>
          <ul v-if="g.items.length" class="mt-3 space-y-3">
            <li v-for="f in g.items" :key="f.title" class="card relative p-4" :class="g.gap ? 'border-pumpkin/40' : ''">
              <p class="text-ink">{{ f.title }}</p>
              <p class="mt-1 text-sm text-mist">{{ f.detail }}</p>
              <div class="mt-2"><EvidenceChips :refs="f.evidenceRefs" :run-id="runId" :title="f.title" /></div>
            </li>
          </ul>
          <p v-else class="mt-3 text-sm text-mist">None found in the evidence collected.</p>
        </section>
      </div>
    </div>
  </div>
</template>
