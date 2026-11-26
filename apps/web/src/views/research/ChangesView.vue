<script setup lang="ts">
// What changed since the previous snapshot. Material changes first; minor ones on request (spec §27).
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import EvidenceChips from '@/components/EvidenceChips.vue'
import StateBlock from '@/components/StateBlock.vue'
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
  <div>
    <h2 class="rise font-display text-3xl text-ink">What changed</h2>
    <StateBlock
      v-if="!a.hasPrevious"
      class="mt-6"
      kind="empty"
      title="Nothing to compare yet"
      detail="This is the first research of these companies. Refresh it in a week or two and Vesper will show positioning, pricing and page changes since today."
    >
      <button type="button" class="btn-secondary" :disabled="store.running" @click="store.refresh()">Refresh now</button>
    </StateBlock>

    <template v-else>
      <p class="mt-2 text-mist">Compared with each company's previous snapshot. Only changes likely to matter are shown.</p>
      <button v-if="minorCount" type="button" class="btn-quiet -ml-3 mt-2" :aria-pressed="showMinor" @click="showMinor = !showMinor">
        {{ showMinor ? 'Hide minor changes' : `Show ${minorCount} minor changes` }}
      </button>
      <div class="mt-8 space-y-10">
        <section v-for="(c, n) in byCompany" :key="c.domain" :aria-label="c.brand" class="rise" :style="{ '--i': n + 1 }">
          <h3 class="section-title">{{ c.brand }}</h3>
          <TransitionGroup v-if="c.changes.length" name="item" tag="ul" class="mt-3 space-y-3">
            <li v-for="ch in c.changes" :key="ch.title" class="card flex gap-4 p-4">
              <span
                class="flex size-8 shrink-0 items-center justify-center rounded-full border font-mono"
                :class="ch.direction === 'down' ? 'border-blood/50 text-blood' : ch.direction === 'up' ? 'border-violet/60 text-violet' : 'border-line text-mist'"
                aria-hidden="true"
              >{{ arrow(ch.direction) }}</span>
              <div class="min-w-0">
                <p class="text-ink">{{ ch.title }}</p>
                <p v-if="ch.before || ch.after" class="mt-1 text-sm text-fog">{{ ch.before }} → {{ ch.after }}</p>
                <p class="mt-2 text-mist">{{ ch.whyItMatters }}</p>
                <div class="mt-2"><EvidenceChips :refs="ch.evidenceRefs" :run-id="runId" :title="`${c.brand}: ${ch.title}`" /></div>
              </div>
            </li>
          </TransitionGroup>
          <p v-else class="mt-2 text-mist">No material changes.</p>
        </section>
      </div>
    </template>

    <section v-if="runs.length > 1" class="mt-14" aria-labelledby="history">
      <h3 id="history" class="section-title">Run history</h3>
      <ul class="mt-3 space-y-1">
        <li v-for="r in runs" :key="r.id">
          <RouterLink
            :to="{ name: 'changes', params: { id: store.research!.id }, query: { run: r.id } }"
            class="flex min-h-11 items-center gap-3 text-sm"
            :class="r.id === store.shownRun?.id ? 'text-ink' : 'text-violet hover:text-ink'"
          >
            <span class="size-2 rounded-full" :class="r.id === store.shownRun?.id ? 'bg-pumpkin' : 'bg-edge'" aria-hidden="true" />
            {{ formatDateTime(r.finishedAt ?? r.createdAt) }}<span v-if="r.id === store.shownRun?.id" class="text-fog">(viewing)</span>
          </RouterLink>
        </li>
      </ul>
    </section>
  </div>
</template>
