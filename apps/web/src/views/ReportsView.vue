<script setup lang="ts">
// Reports (spec §29): export the latest finished run as a short brief, a detailed analysis, or JSON.
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { ResearchSummary } from '@vesper/core/types'
import { api } from '@/api'
import StateBlock from '@/components/StateBlock.vue'
import { formatDate } from '@/format'

const items = ref<ResearchSummary[] | null>(null)
const error = ref<string | null>(null)

async function load() {
  error.value = null
  try {
    items.value = await api.listResearch()
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}
onMounted(load)
const ready = computed(() => (items.value ?? []).filter(r => r.latestRun && (r.latestRun.status === 'completed' || r.latestRun.status === 'partial' || r.runCount > 1)))
</script>

<template>
  <div>
  <h1 class="rise font-display text-4xl text-ink">Reports</h1>
  <p class="rise mt-2 max-w-prose text-mist" style="--i: 1">Download a research for leadership, a client or your own notes. The brief covers the essentials; the detailed version adds the comparison, all limitations and the evidence table.</p>

  <div class="mt-8">
    <StateBlock v-if="error" kind="error" title="Couldn't load research" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
    <StateBlock v-else-if="!items" kind="loading" title="Loading research…" />
    <StateBlock v-else-if="!ready.length" kind="empty" title="No finished research to export" detail="Reports are available once a research run completes.">
      <RouterLink to="/" class="btn-primary">Research a company</RouterLink>
    </StateBlock>
    <ul v-else class="divide-y divide-line rounded-card border border-line bg-dusk">
      <li v-for="(r, n) in ready" :key="r.id" class="rise flex flex-col gap-3 p-4 transition-colors duration-150 hover:bg-twilight/50 lg:flex-row lg:items-center lg:justify-between" :style="{ '--i': Math.min(n, 8) }">
        <div>
          <p class="font-medium text-ink">{{ r.target.name }}<template v-if="r.competitors.length"> vs {{ r.competitors.map(c => c.name).join(', ') }}</template></p>
          <p class="text-sm text-fog">Latest run {{ formatDate(r.latestRun?.finishedAt ?? r.latestRun?.createdAt) }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a :href="api.exportUrl(r.id, 'md', 'brief')" class="btn-secondary" download>Short brief (.md)</a>
          <a :href="api.exportUrl(r.id, 'md', 'detailed')" class="btn-quiet" download>Detailed (.md)</a>
          <a :href="api.exportUrl(r.id, 'json')" class="btn-quiet" download>Data (.json)</a>
        </div>
      </li>
    </ul>
  </div>
  </div>
</template>
