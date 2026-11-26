<script setup lang="ts">
// What changed since the previous snapshot. Material changes first; minor ones on request (spec §27).
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import EvidenceChips from '@/components/EvidenceChips.vue'
import { formatDateTime } from '@/format'
import { useResearchStore } from '@/stores/research'

defineProps<{ runId: string }>()
const store = useResearchStore()
const a = computed(() => store.analysis!)
const showMinor = ref(false)
const minorCount = computed(() => a.value.changes.filter(c => !c.material).length)
const byCompany = computed(() =>
  a.value.companies.map(p => ({ brand: p.brand, domain: p.domain, changes: a.value.changes.filter(c => c.domain === p.domain && (c.material || showMinor.value)) })),
)
const arrow = (d: string) => (d === 'up' ? '↑' : d === 'down' ? '↓' : '→')
const runs = computed(() => store.research?.runs.filter(r => r.status === 'completed' || r.status === 'partial') ?? [])
</script>

<template>
  <h2 class="font-display text-2xl text-ink">What changed</h2>
  <div v-if="!a.hasPrevious" class="card mt-6 p-6">
    <h3 class="font-medium text-ink">Nothing to compare yet</h3>
    <p class="mt-2 max-w-prose text-mist">This is the first research of these companies. Refresh it in a week or two and Vesper will show positioning, pricing and page changes since today.</p>
    <button type="button" class="btn-secondary mt-4" :disabled="store.running" @click="store.refresh()">Refresh now</button>
  </div>

  <template v-else>
    <p class="mt-2 text-mist">Compared with each company's previous snapshot. Only changes likely to matter are shown.</p>
    <button v-if="minorCount" type="button" class="btn-quiet -ml-3 mt-2" :aria-pressed="showMinor" @click="showMinor = !showMinor">
      {{ showMinor ? 'Hide minor changes' : `Show ${minorCount} minor changes` }}
    </button>
    <div class="mt-6 space-y-8">
      <section v-for="c in byCompany" :key="c.domain" :aria-label="c.brand">
        <h3 class="section-title">{{ c.brand }}</h3>
        <ul v-if="c.changes.length" class="mt-3 space-y-3">
          <li v-for="ch in c.changes" :key="ch.title" class="card p-4">
            <p class="text-ink"><span class="mr-2 font-mono text-violet" aria-hidden="true">{{ arrow(ch.direction) }}</span>{{ ch.title }}</p>
            <p v-if="ch.before || ch.after" class="mt-1 text-sm text-fog">{{ ch.before }} → {{ ch.after }}</p>
            <p class="mt-2 text-mist">{{ ch.whyItMatters }}</p>
            <div class="mt-2"><EvidenceChips :refs="ch.evidenceRefs" :run-id="runId" :title="`${c.brand}: ${ch.title}`" /></div>
          </li>
        </ul>
        <p v-else class="mt-2 text-mist">No material changes.</p>
      </section>
    </div>
  </template>

  <section v-if="runs.length > 1" class="mt-12" aria-labelledby="history">
    <h3 id="history" class="section-title">Run history</h3>
    <ul class="mt-3 space-y-1">
      <li v-for="r in runs" :key="r.id">
        <RouterLink :to="{ name: 'changes', params: { id: store.research!.id }, query: { run: r.id } }" class="flex min-h-11 items-center text-sm" :class="r.id === store.shownRun?.id ? 'text-ink' : 'text-violet'">
          {{ formatDateTime(r.finishedAt ?? r.createdAt) }}<span v-if="r.id === store.shownRun?.id" class="ml-2 text-fog">(viewing)</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
