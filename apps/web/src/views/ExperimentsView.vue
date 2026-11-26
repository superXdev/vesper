<script setup lang="ts">
// Experiment workspace (spec §19): the bridge from intelligence to action.
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { motion } from 'motion-v'
import type { ExperimentDto, ExperimentStatus } from '@vesper/core/types'
import { api } from '@/api'
import EvidenceChips from '@/components/EvidenceChips.vue'
import StateBlock from '@/components/StateBlock.vue'
import { formatDate } from '@/format'

const route = useRoute()
const items = ref<ExperimentDto[] | null>(null)
const error = ref<string | null>(null)
const rowError = ref<Record<string, string>>({})
const filter = ref<ExperimentStatus | 'all'>('all')

const statuses: { id: ExperimentStatus; label: string }[] = [
  { id: 'planned', label: 'Planned' },
  { id: 'running', label: 'Running' },
  { id: 'done', label: 'Done' },
  { id: 'dropped', label: 'Dropped' },
]

async function load() {
  error.value = null
  try {
    items.value = await api.experiments()
    await nextTick()
    const id = route.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' })
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}
onMounted(load)

const shown = computed(() => (items.value ?? []).filter(e => filter.value === 'all' || e.status === filter.value))
const ratio = (e: ExperimentDto) => (e.tasks.length ? e.tasks.filter(t => t.done).length / e.tasks.length : 0)
const progress = (e: ExperimentDto) => `${e.tasks.filter(t => t.done).length} of ${e.tasks.length} tasks done`

async function save(e: ExperimentDto, patch: Parameters<typeof api.updateExperiment>[1]) {
  delete rowError.value[e.id]
  try {
    Object.assign(e, await api.updateExperiment(e.id, patch))
  } catch (err) {
    rowError.value[e.id] = err instanceof Error ? err.message : String(err)
  }
}
const toggleTask = (e: ExperimentDto, i: number) => save(e, { tasks: e.tasks.map((t, n) => (n === i ? { ...t, done: !t.done } : t)) })

async function remove(e: ExperimentDto) {
  if (!window.confirm(`Delete the experiment "${e.title}"?`)) return
  try {
    await api.deleteExperiment(e.id)
    items.value = items.value!.filter(x => x.id !== e.id)
  } catch (err) {
    rowError.value[e.id] = err instanceof Error ? err.message : String(err)
  }
}
</script>

<template>
  <div>
  <h1 class="rise font-display text-4xl text-ink">Experiments</h1>
  <p class="rise mt-2 text-mist" style="--i: 1">Opportunities you've turned into tests. Each keeps the evidence it was based on.</p>

  <div class="mt-8">
    <StateBlock v-if="error" kind="error" title="Couldn't load experiments" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
    <StateBlock v-else-if="!items" kind="loading" title="Loading experiments…" />
    <StateBlock v-else-if="!items.length" kind="empty" title="No experiments yet" detail="Open a research, pick an opportunity and choose Create experiment. Its plan, tasks and evidence carry over.">
      <RouterLink to="/research" class="btn-secondary">Go to research</RouterLink>
    </StateBlock>

    <template v-else>
      <div class="inline-flex max-w-full flex-wrap gap-1 rounded-card border border-line bg-dusk p-1" role="group" aria-label="Filter by status">
        <button
          v-for="f in [{ id: 'all', label: 'All' }, ...statuses]"
          :key="f.id"
          type="button"
          class="relative min-h-11 rounded-control px-3 text-sm transition-colors duration-150"
          :class="filter === f.id ? 'text-ink' : 'text-mist hover:text-ink'"
          :aria-pressed="filter === f.id"
          @click="filter = f.id as typeof filter"
        >
          <motion.span
            v-if="filter === f.id"
            layout-id="experiment-filter"
            class="absolute inset-0 rounded-control border border-edge bg-twilight"
            :transition="{ type: 'spring', stiffness: 420, damping: 34 }"
          />
          <span class="relative">{{ f.label }}</span>
        </button>
      </div>
      <p v-if="!shown.length" class="mt-6 text-mist">No experiments with this status.</p>

      <TransitionGroup name="item" tag="ul" class="mt-6 space-y-4">
        <li v-for="e in shown" :id="e.id" :key="e.id" class="card scroll-mt-[calc(var(--header-h)+1rem)] p-5 sm:p-6" :class="route.hash === `#${e.id}` ? 'border-pumpkin/60' : ''">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <p class="text-sm text-fog">
                <template v-if="e.company">{{ e.company.name }} · </template>Created {{ formatDate(e.createdAt) }}
                <template v-if="e.durationDays"> · {{ e.durationDays }} days</template>
              </p>
              <h2 class="mt-1 font-display text-xl text-ink">{{ e.title }}</h2>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <label :for="`status-${e.id}`" class="sr-only">Status</label>
              <select :id="`status-${e.id}`" class="input w-auto" :value="e.status" @change="save(e, { status: ($event.target as HTMLSelectElement).value as ExperimentStatus })">
                <option v-for="s in statuses" :key="s.id" :value="s.id">{{ s.label }}</option>
              </select>
              <button type="button" class="btn-quiet" @click="remove(e)">Delete</button>
            </div>
          </div>

          <dl class="mt-4 grid gap-4 md:grid-cols-2">
            <div><dt class="text-sm font-medium text-ink">Goal</dt><dd class="mt-1 text-mist">{{ e.goal }}</dd></div>
            <div><dt class="text-sm font-medium text-ink">Hypothesis</dt><dd class="mt-1 text-mist">{{ e.hypothesis }}</dd></div>
          </dl>

          <fieldset v-if="e.tasks.length" class="mt-5">
            <legend class="text-sm font-medium text-ink">Tasks <span class="font-normal text-fog">({{ progress(e) }})</span></legend>
            <div class="mt-2 h-1 overflow-hidden rounded-full bg-twilight" aria-hidden="true">
              <div class="h-full rounded-full bg-moss transition-[width] duration-500 ease-out" :style="{ width: `${ratio(e) * 100}%` }" />
            </div>
            <ul class="mt-2 space-y-1">
              <li v-for="(t, i) in e.tasks" :key="i">
                <label class="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" class="size-4 accent-violet" :checked="t.done" @change="toggleTask(e, i)" />
                  <span class="transition-colors duration-200" :class="t.done ? 'text-fog line-through' : 'text-ink'">{{ t.text }}</span>
                </label>
              </li>
            </ul>
          </fieldset>

          <p v-if="e.metrics.length" class="mt-4 text-sm text-mist">Measure: {{ e.metrics.join(', ') }}</p>
          <p v-if="e.evidenceRefs.length && e.runId" class="mt-3 flex flex-wrap items-center gap-2 text-sm text-mist">
            Based on <EvidenceChips :refs="e.evidenceRefs" :run-id="e.runId" :title="e.title" :max="6" />
          </p>
          <RouterLink v-if="e.researchId" :to="{ name: 'opportunities', params: { id: e.researchId } }" class="link mt-3 inline-block text-sm">Open the research</RouterLink>
          <p v-if="rowError[e.id]" class="mt-2 text-sm text-blood" role="alert">{{ rowError[e.id] }}</p>
        </li>
      </TransitionGroup>
    </template>
  </div>
  </div>
</template>
