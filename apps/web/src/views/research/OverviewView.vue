<script setup lang="ts">
// Overview (spec §9): what they do, how they grow, top insights, opportunities, what changed.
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
const topInsights = computed(() => a.value.insights.filter(i => !i.domain || i.domain === target.value.domain).slice(0, 3))
const topOpps = computed(() => a.value.opportunities.slice(0, 3))
const targetChanges = computed(() => a.value.changes.filter(c => c.domain === target.value.domain && c.material))
const otherChanges = computed(() => a.value.changes.filter(c => c.domain !== target.value.domain && c.material).length)
const gaps = computed(() => a.value.coverage.areasTotal - a.value.coverage.areasCompleted)
const arrow = (d: string) => (d === 'up' ? '↑' : d === 'down' ? '↓' : '→')
</script>

<template>
  <div class="space-y-12">
    <!-- What does this company do? -->
    <section aria-labelledby="snapshot">
      <h2 id="snapshot" class="sr-only">Company snapshot</h2>
      <p v-if="target.whatTheyDo" class="max-w-3xl text-xl leading-relaxed text-ink">
        {{ target.whatTheyDo.text }}
        <EvidenceChips :refs="target.whatTheyDo.evidenceRefs" :run-id="runId" title="What they do" />
      </p>
      <p v-else class="text-mist">We couldn't read a description from the homepage.</p>
      <p v-if="target.tags.length || target.pricing.model !== 'Unknown'" class="mt-3 text-mist">
        {{ [...target.tags, target.pricing.model !== 'Unknown' ? target.pricing.model : null].filter(Boolean).join(' · ') }}
      </p>
      <p v-if="a.summary" class="mt-6 max-w-3xl border-l-2 border-violet pl-4 text-mist">{{ a.summary }}</p>
    </section>

    <div class="grid gap-10 lg:grid-cols-[1fr_20rem]">
      <!-- How do they acquire customers? -->
      <section aria-labelledby="grow">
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

      <!-- What's happening -->
      <section aria-labelledby="happening">
        <h2 id="happening" class="section-title">What changed</h2>
        <div class="mt-4 space-y-3">
          <p v-if="!a.hasPrevious" class="text-mist">This is the first run. Refresh later to see what changes.</p>
          <p v-else-if="!targetChanges.length" class="text-mist">No material changes at {{ target.brand }} since the last run.</p>
          <ul v-else class="space-y-3">
            <li v-for="c in targetChanges.slice(0, 4)" :key="c.title" class="flex gap-3">
              <span class="font-mono text-violet" aria-hidden="true">{{ arrow(c.direction) }}</span>
              <span class="text-ink">{{ c.title }}</span>
            </li>
          </ul>
          <RouterLink v-if="a.hasPrevious" :to="{ name: 'changes', params: { id: store.research!.id } }" class="link text-sm">
            See all changes<template v-if="otherChanges"> ({{ otherChanges }} at competitors)</template>
          </RouterLink>
        </div>

        <h2 class="section-title mt-10">Coverage</h2>
        <p class="mt-3 text-mist">{{ a.coverage.areasCompleted }} of {{ a.coverage.areasTotal }} research areas completed · {{ plural(a.coverage.sourcesChecked, 'evidence item') }}</p>
        <p v-if="gaps" class="mt-1 text-sm text-fog">Some data couldn't be retrieved. The research is still usable.</p>
        <details v-if="a.limitations.length" class="mt-2">
          <summary class="min-h-11 cursor-pointer py-2 text-sm text-violet">See limitations</summary>
          <ul class="mt-2 space-y-2 text-sm text-mist">
            <li v-for="(l, i) in a.limitations.slice(0, 12)" :key="i">
              <span class="text-ink">{{ l.brand }}</span>, {{ l.area }}: {{ l.reason }}
              <a v-if="l.manualCheck" :href="l.manualCheck" target="_blank" rel="noopener noreferrer nofollow" class="link">Check by hand</a>
            </li>
          </ul>
        </details>
        <p v-if="a.aiError" class="mt-3 text-sm text-wax">AI analysis failed ({{ a.aiError }}). These results use rule-based analysis.</p>
      </section>
    </div>

    <section aria-labelledby="insights">
      <h2 id="insights" class="section-title">Top insights</h2>
      <div v-if="topInsights.length" class="mt-4 grid gap-4 md:grid-cols-3">
        <InsightCard v-for="i in topInsights" :key="i.key" :insight="i" :run-id="runId" />
      </div>
      <p v-else class="mt-3 text-mist">Not enough public evidence for confident insights yet. Adding competitors or a Scrape Creators key widens what Vesper can see.</p>
      <RouterLink :to="{ name: 'strategy', params: { id: store.research!.id } }" class="link mt-4 inline-block text-sm">See the full strategy</RouterLink>
    </section>

    <section aria-labelledby="opps">
      <h2 id="opps" class="section-title">Where the opportunities are</h2>
      <div v-if="topOpps.length" class="mt-4 space-y-4">
        <OpportunityCard v-for="(o, n) in topOpps" :key="o.key" :opportunity="o" :run-id="runId" :rank="n + 1" :featured="n === 0" />
        <RouterLink v-if="a.opportunities.length > 3" :to="{ name: 'opportunities', params: { id: store.research!.id } }" class="link inline-block text-sm">
          See all {{ a.opportunities.length }} opportunities
        </RouterLink>
      </div>
      <p v-else class="mt-3 text-mist">No evidence-backed opportunities yet. Opportunities come from patterns across companies, so adding 2 to 4 competitors usually surfaces them.</p>
    </section>
  </div>
</template>
