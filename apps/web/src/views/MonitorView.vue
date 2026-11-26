<script setup lang="ts">
// Watchlist (spec §27): only material changes, grouped by company. Refreshes are manual in this MVP.
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { MonitorEntry } from '@vesper/core/types'
import { api } from '@/api'
import StateBlock from '@/components/StateBlock.vue'
import { relativeTime } from '@/format'

const items = ref<MonitorEntry[] | null>(null)
const error = ref<string | null>(null)
const busy = ref<string | null>(null)
const actionError = ref<string | null>(null)

async function load() {
  error.value = null
  try {
    items.value = await api.monitor()
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}
onMounted(load)

async function refresh(m: MonitorEntry) {
  if (!m.researchId) return
  busy.value = m.company.id
  actionError.value = null
  try {
    await api.refresh(m.researchId)
    await load()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = null
  }
}
async function unwatch(m: MonitorEntry) {
  await api.watch(m.company.id, false)
  items.value = items.value!.filter(x => x.company.id !== m.company.id)
}
const arrow = (d: string) => (d === 'up' ? '↑' : d === 'down' ? '↓' : '→')
const running = (s: string | null) => s === 'queued' || s === 'running' || s === 'analyzing'
</script>

<template>
  <div>
  <h1 class="rise font-display text-4xl text-ink">Monitor</h1>
  <p class="rise mt-2 max-w-prose text-mist" style="--i: 1">Companies you watch, with the material changes from their latest research. Refresh a company to check it again. Scheduled checks come later.</p>
  <p v-if="actionError" class="mt-3 text-blood" role="alert">{{ actionError }}</p>

  <div class="mt-8">
    <StateBlock v-if="error" kind="error" title="Couldn't load the watchlist" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
    <StateBlock v-else-if="!items" kind="loading" title="Loading watchlist…" />
    <StateBlock v-else-if="!items.length" kind="empty" title="You're not watching any companies" detail="Open a research and choose Watch to follow a company here.">
      <RouterLink to="/research" class="btn-secondary">Go to research</RouterLink>
    </StateBlock>
    <TransitionGroup v-else name="item" tag="ul" class="space-y-4">
      <li v-for="(m, n) in items" :key="m.company.id" class="card rise p-5 sm:p-6" :style="{ '--i': Math.min(n, 6) }">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 class="font-display text-xl text-ink">{{ m.company.name }} <span class="font-sans text-sm font-normal text-fog">{{ m.company.domain }}</span></h2>
            <p class="flex items-center gap-2 text-sm text-fog"><span class="size-2 rounded-full" :class="running(m.runStatus) ? 'animate-pulse bg-violet' : m.changes.length ? 'bg-pumpkin' : 'bg-edge'" aria-hidden="true" />{{ running(m.runStatus) ? 'Checking now…' : m.lastCheckedAt ? `Last checked ${relativeTime(m.lastCheckedAt)}` : 'Not checked yet' }}</p>
          </div>
          <div class="flex gap-2">
            <button v-if="m.researchId" type="button" class="btn-secondary" :disabled="busy === m.company.id || running(m.runStatus)" @click="refresh(m)">Check again</button>
            <button type="button" class="btn-quiet" @click="unwatch(m)">Stop watching</button>
          </div>
        </div>
        <ul v-if="m.changes.length" class="mt-4 space-y-2">
          <li v-for="c in m.changes" :key="c.title">
            <p class="text-ink"><span class="mr-2 font-mono text-violet" aria-hidden="true">{{ arrow(c.direction) }}</span>{{ c.title }}</p>
            <p class="ml-6 text-sm text-mist">{{ c.whyItMatters }}</p>
          </li>
        </ul>
        <p v-else class="mt-4 text-mist">{{ m.hasPrevious ? 'No material changes.' : 'Only one snapshot so far. Check again later to see changes.' }}</p>
        <RouterLink v-if="m.researchId" :to="{ name: m.changes.length ? 'changes' : 'overview', params: { id: m.researchId } }" class="link mt-3 inline-block text-sm">Open research</RouterLink>
      </li>
    </TransitionGroup>
  </div>
  </div>
</template>
