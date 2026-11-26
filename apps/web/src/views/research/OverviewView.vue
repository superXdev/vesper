<script setup lang="ts">
// Overview (spec §9): what they do, how they grow, top insights, opportunities, what changed.
// Focal point: the top opportunity, in the right column next to the answer to "what do they do".
// Reading order follows the spec's questions; each block rises in that order.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import EvidenceChips from '@/components/EvidenceChips.vue'
import InsightCard from '@/components/InsightCard.vue'
import OpportunityCard from '@/components/OpportunityCard.vue'
import SignalBar from '@/components/SignalBar.vue'
import { plural } from '@/format'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const a = computed(() => store.analysis!)
const target = computed(() => store.target!)
const id = computed(() => store.research!.id)
const topInsights = computed(() => a.value.insights.filter(i => !i.domain || i.domain === target.value.domain).slice(0, 3))
const topOpp = computed(() => a.value.opportunities[0])
const moreOpps = computed(() => a.value.opportunities.slice(1, 3))
const targetChanges = computed(() => a.value.changes.filter(c => c.domain === target.value.domain && c.material))
const otherChanges = computed(() => a.value.changes.filter(c => c.domain !== target.value.domain && c.material).length)
const gaps = computed(() => a.value.coverage.areasTotal - a.value.coverage.areasCompleted)
const coveragePct = computed(() => (a.value.coverage.areasTotal ? (a.value.coverage.areasCompleted / a.value.coverage.areasTotal) * 100 : 0))
const arrow = (d: string) => (d === 'up' ? '↑' : d === 'down' ? '↓' : '→')
const tags = computed(() => [...target.value.tags, target.value.pricing.model !== 'Unknown' ? target.value.pricing.model : null].filter(Boolean) as string[])
</script>

<template>
  <div class="space-y-14">
    <!-- What does this company do? -->
    <section aria-labelledby="snapshot" class="rise">
      <h2 id="snapshot" class="sr-only">Company snapshot</h2>
      <p v-if="target.whatTheyDo" class="max-w-3xl font-display text-2xl leading-snug text-ink sm:text-3xl">
        {{ target.whatTheyDo.text }}
        <EvidenceChips :refs="target.whatTheyDo.evidenceRefs" :run-id="runId" title="What they do" />
      </p>
      <p v-else class="text-mist">We couldn't read a description from the homepage.</p>
      <ul v-if="tags.length" class="mt-4 flex flex-wrap gap-2" aria-label="Tags">
        <li v-for="t in tags" :key="t" class="rounded-control border border-line px-2 py-0.5 text-sm text-mist">{{ t }}</li>
      </ul>
      <p v-if="a.summary" class="mt-6 max-w-3xl border-l-2 border-violet pl-4 text-mist">{{ a.summary }}</p>
    </section>

    <div class="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <!-- How do they acquire customers? -->
      <section aria-labelledby="grow" class="rise" style="--i: 1">
        <h2 id="grow" class="section-title">How they grow</h2>
        <ul class="mt-4 divide-y divide-line">
          <li v-for="c in target.categories" :key="c.category" class="grid gap-1 py-3 sm:grid-cols-[9rem_10rem_1fr] sm:items-center sm:gap-4">
            <span class="text-ink">{{ c.label }}</span>
            <SignalBar :signal="c.signal" :strength="c.strength" />
            <span class="text-sm text-fog">{{ c.summary }}</span>
          </li>
        </ul>
        <p class="mt-3 text-sm text-fog">Signals come from public evidence such as pages, pricing and listings. They are not traffic or spend estimates. "Not checked" means we couldn't look, not that the channel is unused.</p>
      </section>

      <aside class="space-y-8">
        <!-- What changed recently? -->
        <section aria-labelledby="happening" class="card rise p-5" style="--i: 2">
          <h2 id="happening" class="section-title">What's happening</h2>
          <div class="mt-3 space-y-3">
            <p v-if="!a.hasPrevious" class="text-mist">This is the first run. Refresh later to see what changes.</p>
            <p v-else-if="!targetChanges.length" class="text-mist">No material changes at {{ target.brand }} since the last run.</p>
            <ul v-else class="space-y-2.5">
              <li v-for="c in targetChanges.slice(0, 4)" :key="c.title" class="flex gap-3">
                <span class="font-mono" :class="c.direction === 'down' ? 'text-blood' : 'text-violet'" aria-hidden="true">{{ arrow(c.direction) }}</span>
                <span class="text-ink">{{ c.title }}</span>
              </li>
            </ul>
            <RouterLink v-if="a.hasPrevious" :to="{ name: 'changes', params: { id } }" class="link inline-block text-sm">
              See all changes<template v-if="otherChanges"> ({{ otherChanges }} at competitors)</template>
            </RouterLink>
          </div>
        </section>

        <section aria-labelledby="coverage" class="rise" style="--i: 3">
          <h2 id="coverage" class="section-title">Coverage</h2>
          <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-twilight" aria-hidden="true">
            <div class="h-full rounded-full bg-moss" :style="{ width: `${coveragePct}%` }" />
          </div>
          <p class="mt-2 text-mist">{{ a.coverage.areasCompleted }} of {{ a.coverage.areasTotal }} research areas completed · {{ plural(a.coverage.sourcesChecked, 'evidence item') }}</p>
          <p v-if="gaps" class="mt-1 text-sm text-fog">Some data couldn't be retrieved. The research is still usable.</p>
          <details v-if="a.limitations.length" class="group mt-2">
            <summary class="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm text-violet">
              <span class="transition-transform duration-200 group-open:rotate-90" aria-hidden="true">›</span>
              See limitations
            </summary>
            <ul class="mt-2 space-y-2 text-sm text-mist">
              <li v-for="(l, i) in a.limitations.slice(0, 12)" :key="i">
                <span class="text-ink">{{ l.brand }}</span>, {{ l.area }}: {{ l.reason }}
                <a v-if="l.manualCheck" :href="l.manualCheck" target="_blank" rel="noopener noreferrer nofollow" class="link">Check by hand</a>
              </li>
            </ul>
          </details>
          <p v-if="a.aiError" class="mt-3 text-sm text-wax">AI analysis failed ({{ a.aiError }}). These results use rule-based analysis.</p>
        </section>
      </aside>
    </div>

    <!-- Where are the opportunities? -->
    <section aria-labelledby="opps">
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="opps" class="font-display text-2xl text-ink">Where the opportunities are</h2>
        <RouterLink v-if="a.opportunities.length > 3" :to="{ name: 'opportunities', params: { id } }" class="link text-sm">
          See all {{ a.opportunities.length }} opportunities
        </RouterLink>
      </div>
      <div v-if="topOpp" class="mt-5 space-y-4">
        <OpportunityCard :opportunity="topOpp" :run-id="runId" :rank="1" featured />
        <div v-if="moreOpps.length" class="grid gap-4 lg:grid-cols-2">
          <OpportunityCard v-for="(o, n) in moreOpps" :key="o.key" :opportunity="o" :run-id="runId" :rank="n + 2" />
        </div>
      </div>
      <p v-else class="mt-3 text-mist">No evidence-backed opportunities yet. Opportunities come from patterns across companies, so adding 2 to 4 competitors usually surfaces them.</p>
    </section>

    <!-- What are they doing particularly well? -->
    <section aria-labelledby="insights">
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="insights" class="font-display text-2xl text-ink">Top insights</h2>
        <RouterLink :to="{ name: 'strategy', params: { id } }" class="link text-sm">See the full strategy</RouterLink>
      </div>
      <div v-if="topInsights.length" class="mt-5 grid gap-4 md:grid-cols-3">
        <InsightCard v-for="(i, n) in topInsights" :key="i.key" :insight="i" :run-id="runId" :index="n + 4" />
      </div>
      <p v-else class="mt-3 text-mist">Not enough public evidence for confident insights yet. Adding competitors or a Scrape Creators key widens what Vesper can see.</p>
    </section>
  </div>
</template>
