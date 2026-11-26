<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { ResearchSummary } from '@vesper/core/types'
import { api } from '@/api'
import StateBlock from '@/components/StateBlock.vue'
import { relativeTime, runStatusLabel, scopeLabel } from '@/format'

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

const statusClass = (s?: string) => (s === 'completed' ? 'text-moss' : s === 'partial' ? 'text-wax' : s === 'failed' ? 'text-blood' : 'text-mist')
</script>

<template>
  <h1 class="font-display text-3xl text-ink">Research</h1>
  <p class="mt-2 text-mist">Every company you've researched, newest first.</p>

  <div class="mt-8">
    <StateBlock v-if="error" kind="error" title="Couldn't load your research" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
    <StateBlock v-else-if="!items" kind="loading" title="Loading research…" />
    <StateBlock v-else-if="!items.length" kind="empty" title="No research yet" detail="Start with one company website. You can add competitors before it runs.">
      <RouterLink to="/" class="btn-primary">Research a company</RouterLink>
    </StateBlock>
    <ul v-else class="divide-y divide-line rounded-card border border-line bg-dusk">
      <li v-for="r in items" :key="r.id">
        <RouterLink :to="{ name: 'overview', params: { id: r.id } }" class="flex flex-col gap-1 p-4 transition-colors duration-150 hover:bg-twilight sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <p class="font-medium text-ink">
              {{ r.target.name }} <span class="font-normal text-fog">{{ r.target.domain }}</span>
            </p>
            <p class="truncate text-sm text-mist">
              {{ scopeLabel[r.scope] }}<template v-if="r.competitors.length"> · vs {{ r.competitors.map(c => c.name).join(', ') }}</template>
            </p>
          </div>
          <div class="text-sm sm:text-right">
            <p :class="statusClass(r.latestRun?.status)">{{ r.latestRun ? runStatusLabel[r.latestRun.status] : 'Not started' }}</p>
            <p class="text-fog">{{ relativeTime(r.latestRun?.createdAt ?? r.createdAt) }} · {{ r.runCount }} {{ r.runCount === 1 ? 'run' : 'runs' }}</p>
          </div>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
