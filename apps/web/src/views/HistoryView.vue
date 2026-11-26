<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { ResearchSummary } from '@vesper/core/types'
import { api } from '@/api'
import StateBlock from '@/components/StateBlock.vue'
import SiteIcon from '@/components/SiteIcon.vue'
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
const dot = (s?: string) => (s === 'completed' ? 'bg-moss' : s === 'partial' ? 'bg-wax' : s === 'failed' ? 'bg-blood' : s === 'queued' || s === 'running' || s === 'analyzing' ? 'bg-violet animate-pulse' : 'bg-edge')
</script>

<template>
  <div>
    <header class="rise flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="font-display text-4xl text-ink">Research</h1>
        <p class="mt-2 text-mist">Every company you've researched, newest first.</p>
      </div>
    </header>

    <div class="mt-8">
      <StateBlock v-if="error" kind="error" title="Couldn't load your research" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
      <StateBlock v-else-if="!items" kind="loading" title="Loading research…" />
      <StateBlock v-else-if="!items.length" kind="empty" title="No research yet" detail="Start with one company website. You can add competitors before it runs.">
        <RouterLink to="/" class="btn-primary">Research a company</RouterLink>
      </StateBlock>
      <ul v-else class="grid gap-3 md:grid-cols-2">
        <li v-for="(r, n) in items" :key="r.id" class="rise" :style="{ '--i': Math.min(n, 8) }">
          <RouterLink v-lantern :to="{ name: 'overview', params: { id: r.id } }" class="card lantern flex h-full flex-col gap-3 p-5">
            <div class="flex items-start justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3">
                <SiteIcon :domain="r.target.domain" :src="r.target.faviconUrl" :size="44" />
                <div class="min-w-0">
                  <p class="truncate font-display text-xl text-ink">{{ r.target.name }}</p>
                  <p class="truncate text-sm text-fog">{{ r.target.domain }}</p>
                </div>
              </div>
              <span class="inline-flex shrink-0 items-center gap-2 text-sm" :class="statusClass(r.latestRun?.status)">
                <span class="size-2 rounded-full" :class="dot(r.latestRun?.status)" aria-hidden="true" />
                {{ r.latestRun ? runStatusLabel[r.latestRun.status] : 'Not started' }}
              </span>
            </div>
            <p class="truncate text-sm text-mist">
              {{ scopeLabel[r.scope] }}<template v-if="r.competitors.length"> · vs {{ r.competitors.map(c => c.name).join(', ') }}</template>
            </p>
            <p class="mt-auto text-sm text-fog">{{ relativeTime(r.latestRun?.createdAt ?? r.createdAt) }} · {{ r.runCount }} {{ r.runCount === 1 ? 'run' : 'runs' }}</p>
          </RouterLink>
        </li>
      </ul>
    </div>
  </div>
</template>
