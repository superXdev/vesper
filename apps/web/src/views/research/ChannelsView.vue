<script setup lang="ts">
// Channels (spec §21, §24, §25): how they acquire attention. SEO shows observed site structure only.
// Channel cards are ordered as the data gives them; the strongest signal gets the wide card.
import { computed } from 'vue'
import CompanyTabs from '@/components/CompanyTabs.vue'
import EvidenceChips from '@/components/EvidenceChips.vue'
import SignalBar from '@/components/SignalBar.vue'
import { useSelectedCompany } from '@/composables'
import { coverageLabel, plural } from '@/format'

defineProps<{ runId: string }>()
const { companies, selected } = useSelectedCompany()
const seo = computed(() => selected.value?.seo)
const pricing = computed(() => selected.value?.pricing)
const strongest = computed(() => {
  const cats = selected.value?.categories ?? []
  return cats.reduce<(typeof cats)[number] | null>((best, c) => (c.signal !== 'unknown' && (!best || c.strength > best.strength) ? c : best), null)?.category
})
const yesNo = (b: boolean) => (b ? 'Yes' : 'Not found')
</script>

<template>
  <div>
    <div v-if="selected && seo && pricing" :key="selected.domain" class="space-y-14">
      <CompanyTabs :companies="companies" />

      <section aria-labelledby="attention">
        <h2 id="attention" class="rise font-display text-3xl text-ink">How {{ selected.brand }} acquires attention</h2>
        <div class="mt-5 grid gap-4 md:grid-cols-2">
          <article
            v-for="(c, n) in selected.categories"
            :key="c.category"
            class="card rise p-5"
            :class="c.category === strongest ? 'border-violet/50 md:col-span-2' : ''"
            :style="{ '--i': n + 1 }"
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="font-medium" :class="c.category === strongest ? 'font-display text-xl text-ink' : 'text-ink'">
                {{ c.label }}<span v-if="c.category === strongest" class="ml-2 font-sans text-sm font-normal text-violet">Strongest signal</span>
              </h3>
              <SignalBar :signal="c.signal" :strength="c.strength" />
            </div>
            <p class="mt-2 text-mist">{{ c.summary }}</p>
            <p class="mt-3 flex flex-wrap items-center gap-2 text-sm text-fog">
              {{ coverageLabel[c.coverage] }}
              <EvidenceChips :refs="c.evidenceRefs" :run-id="runId" :title="`${selected.brand}: ${c.label}`" />
            </p>
          </article>
        </div>
      </section>

      <section aria-labelledby="seo">
        <h2 id="seo" class="font-display text-2xl text-ink">SEO: observed website structure</h2>
        <p class="mt-1 text-sm text-fog">From the sitemap and robots.txt. Vesper does not estimate search traffic, rankings or backlinks.</p>
        <p v-if="!seo.observed" class="mt-4 text-mist">The sitemap couldn't be read, so SEO structure is unknown.</p>
        <template v-else>
          <dl class="mt-5 grid grid-cols-2 divide-line overflow-hidden rounded-card border border-line bg-dusk sm:grid-cols-4 sm:divide-x">
            <div class="p-4"><dt class="text-sm text-fog">Indexed pages</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ seo.totalUrls.toLocaleString('en-US') }}</dd></div>
            <div class="p-4"><dt class="text-sm text-fog">Comparison pages</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ seo.comparisonPages }}</dd></div>
            <div class="p-4"><dt class="text-sm text-fog">Integration pages</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ seo.integrationPages }}</dd></div>
            <div class="p-4"><dt class="text-sm text-fog">Content updates (90 days)</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ seo.contentUpdates90d }}</dd></div>
          </dl>
          <div v-if="seo.programmaticFamilies.length" class="mt-6">
            <h3 class="section-title">Templated page families</h3>
            <ul class="mt-2 divide-y divide-line rounded-card border border-line">
              <li v-for="f in seo.programmaticFamilies" :key="f.path" class="flex flex-col gap-1 p-3 sm:flex-row sm:justify-between">
                <span class="font-mono text-sm break-all text-ink">{{ f.path }}</span>
                <span class="text-sm text-mist">{{ plural(f.count, 'page') }}<template v-if="f.examples[0]"> · e.g. {{ f.examples[0] }}</template></span>
              </li>
            </ul>
          </div>
          <p class="mt-4 text-sm text-mist">
            AI search: {{ seo.llmsTxt ? 'publishes llms.txt' : 'no llms.txt' }}<template v-if="seo.locales.length">. Languages: {{ seo.locales.join(', ') }}</template>.
            <EvidenceChips :refs="seo.evidenceRefs" :run-id="runId" :title="`${selected.brand}: SEO structure`" />
          </p>
        </template>
      </section>

      <section aria-labelledby="pricing" class="grid gap-6 md:grid-cols-[1fr_1fr]">
        <div>
          <h2 id="pricing" class="font-display text-2xl text-ink">Pricing & product</h2>
          <p class="mt-3 text-lg text-ink">{{ pricing.model }} <EvidenceChips :refs="pricing.evidenceRefs" :run-id="runId" :title="`${selected.brand}: pricing`" /></p>
          <p class="mt-3 text-sm text-fog">"Not found" means the page text didn't mention it. It may still exist.</p>
        </div>
        <dl v-if="pricing.model !== 'Unknown'" class="card grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-5 text-sm">
          <dt class="text-fog">Free plan</dt><dd class="text-mist">{{ yesNo(pricing.freePlan) }}</dd>
          <dt class="text-fog">Free trial</dt><dd class="text-mist">{{ pricing.freeTrial ? (pricing.trialDays ? `${pricing.trialDays} days` : 'Yes') : 'Not found' }}</dd>
          <dt class="text-fog">Per seat</dt><dd class="text-mist">{{ yesNo(pricing.perSeat) }}</dd>
          <dt class="text-fog">Usage-based</dt><dd class="text-mist">{{ yesNo(pricing.usageBased) }}</dd>
          <dt class="text-fog">Sales-assisted tier</dt><dd class="text-mist">{{ yesNo(pricing.salesAssisted) }}</dd>
          <dt class="text-fog">Prices seen</dt><dd class="text-mist">{{ pricing.prices.join(', ') || 'None listed' }}</dd>
        </dl>
        <p v-else class="text-mist">No pricing page was found or read.</p>
      </section>
    </div>
  </div>
</template>
