<script setup lang="ts">
// Progress in plain words (spec §7): what Vesper is doing, not which collector is running.
import { computed } from 'vue'
import type { AreaProgress, CompanyProgress, RunDetail } from '@vesper/core/types'
import { plural } from '@/format'

const props = defineProps<{ run: RunDetail; messages: string[]; compact?: boolean }>()
defineEmits<{ cancel: [] }>()

const target = computed(() => props.run.progress.find(p => p.role === 'target'))
const competitors = computed(() => props.run.progress.filter(p => p.role === 'competitor'))
const finished = (a: AreaProgress) => a.status === 'ok' || a.status === 'skipped' || a.status === 'error'
const doneCount = (p: CompanyProgress) => p.areas.filter(finished).length
const allAreas = computed(() => props.run.progress.flatMap(p => p.areas))
const allDone = computed(() => allAreas.value.filter(finished).length)
const brand = computed(() => target.value?.brand ?? 'the company')
const lastMessage = computed(() => props.messages[props.messages.length - 1])

const heading = computed(() =>
  props.run.status === 'queued' ? `Getting ready to research ${brand.value}` : props.run.status === 'analyzing' ? 'Finding insights and opportunities' : `Researching ${brand.value}…`,
)

const marker = (a: AreaProgress) =>
  ({
    ok: { symbol: '✓', cls: 'text-moss', text: 'Done' },
    error: { symbol: '!', cls: 'text-blood', text: "Couldn't retrieve" },
    skipped: { symbol: '–', cls: 'text-fog', text: 'Not checked' },
    running: { symbol: '●', cls: 'text-violet', text: 'In progress' },
    pending: { symbol: '○', cls: 'text-fog', text: 'Waiting' },
  })[a.status]

const finalSteps = computed(() => {
  const analyzing = props.run.status === 'analyzing'
  const steps = []
  if (competitors.value.length) steps.push({ label: 'Comparing competitors', active: analyzing })
  steps.push({ label: 'Finding opportunities', active: analyzing })
  return steps
})
</script>

<template>
  <section v-if="compact" class="card flex flex-wrap items-center justify-between gap-3 p-4" aria-live="polite">
    <p class="text-mist">
      <span class="text-violet" aria-hidden="true">●</span>
      Refreshing: {{ allDone }} of {{ allAreas.length }} areas done. Showing the previous results until it finishes.
    </p>
    <button type="button" class="btn-quiet" @click="$emit('cancel')">Cancel refresh</button>
  </section>

  <section v-else class="card p-6 sm:p-8" aria-labelledby="progress-title">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 id="progress-title" class="font-display text-2xl text-ink">{{ heading }}</h2>
        <p class="mt-2 text-mist" aria-live="polite">
          {{ plural(run.sourcesChecked, 'evidence item') }} collected so far. Research continues in the background, so you can leave this page.
        </p>
      </div>
      <button type="button" class="btn-secondary" @click="$emit('cancel')">Cancel research</button>
    </div>

    <ul v-if="target" class="mt-6 space-y-2" aria-label="Research steps">
      <li v-for="a in target.areas" :key="a.area" class="flex items-start gap-3">
        <span class="w-4 text-center font-mono" :class="marker(a).cls" aria-hidden="true">{{ marker(a).symbol }}</span>
        <span>
          <span :class="a.status === 'pending' ? 'text-fog' : 'text-ink'">{{ a.label }}</span>
          <span class="sr-only">: {{ marker(a).text }}</span>
          <span v-if="a.status === 'skipped' || a.status === 'error'" class="block text-sm text-fog">{{ a.reason || marker(a).text }}</span>
        </span>
      </li>
      <li v-for="s in finalSteps" :key="s.label" class="flex items-start gap-3">
        <span class="w-4 text-center font-mono" :class="s.active ? 'text-violet' : 'text-fog'" aria-hidden="true">{{ s.active ? '●' : '○' }}</span>
        <span :class="s.active ? 'text-ink' : 'text-fog'">{{ s.label }}</span>
      </li>
    </ul>

    <div v-if="competitors.length" class="mt-6 border-t border-line pt-4">
      <p class="section-title">Competitors</p>
      <ul class="mt-2 space-y-1">
        <li v-for="c in competitors" :key="c.companyId" class="flex justify-between gap-4 text-sm">
          <span class="text-ink">{{ c.brand }}</span>
          <span class="text-mist">{{ doneCount(c) }} of {{ c.areas.length }} areas</span>
        </li>
      </ul>
    </div>

    <p v-if="lastMessage" class="mt-4 text-sm text-fog">{{ lastMessage }}</p>
    <p v-if="run.status === 'queued'" class="mt-4 text-sm text-fog">If this doesn't start within a minute, check that the worker is running (pnpm dev starts it).</p>
  </section>
</template>
