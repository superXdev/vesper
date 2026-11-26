<script setup lang="ts">
// Progress in plain words (spec §7): what Vesper is doing, not which collector is running.
// The ghost searches while the run works. Each step's marker changes state with a small pop.
import { computed } from 'vue'
import type { AreaProgress, CompanyProgress, RunDetail } from '@vesper/core/types'
import { plural } from '@/format'
import VesperGhost from './VesperGhost.vue'

const props = defineProps<{ run: RunDetail; messages: string[]; compact?: boolean }>()
defineEmits<{ cancel: [] }>()

const target = computed(() => props.run.progress.find(p => p.role === 'target'))
const competitors = computed(() => props.run.progress.filter(p => p.role === 'competitor'))
const finished = (a: AreaProgress) => a.status === 'ok' || a.status === 'skipped' || a.status === 'error'
const doneCount = (p: CompanyProgress) => p.areas.filter(finished).length
const allAreas = computed(() => props.run.progress.flatMap(p => p.areas))
const allDone = computed(() => allAreas.value.filter(finished).length)
const pct = computed(() => (allAreas.value.length ? Math.round((allDone.value / allAreas.value.length) * 100) : 0))
const brand = computed(() => target.value?.brand ?? 'the company')
const lastMessage = computed(() => props.messages[props.messages.length - 1])

const heading = computed(() =>
  props.run.status === 'queued' ? `Getting ready to research ${brand.value}` : props.run.status === 'analyzing' ? 'Finding insights and opportunities' : `Researching ${brand.value}…`,
)

const marker = (a: AreaProgress) =>
  ({
    ok: { symbol: '✓', cls: 'border-moss/60 text-moss', text: 'Done' },
    error: { symbol: '!', cls: 'border-blood/60 text-blood', text: "Couldn't retrieve" },
    skipped: { symbol: '–', cls: 'border-line text-fog', text: 'Not checked' },
    running: { symbol: '', cls: 'border-violet text-violet', text: 'In progress' },
    pending: { symbol: '', cls: 'border-line text-fog', text: 'Waiting' },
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
    <div class="flex items-center gap-3">
      <VesperGhost :size="32" mood="searching" />
      <p class="text-mist">Refreshing: {{ allDone }} of {{ allAreas.length }} areas done. Showing the previous results until it finishes.</p>
    </div>
    <button type="button" class="btn-quiet" @click="$emit('cancel')">Cancel refresh</button>
  </section>

  <section v-else class="card overflow-hidden" aria-labelledby="progress-title">
    <div class="h-1 bg-twilight" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" aria-label="Research progress">
      <div class="h-full bg-pumpkin transition-[width] duration-700 ease-out" :style="{ width: `${Math.max(pct, 3)}%` }" />
    </div>
    <div class="grid gap-8 p-6 sm:p-8 md:grid-cols-[auto_1fr]">
      <div class="moonrise flex justify-center md:block">
        <VesperGhost :size="120" mood="searching" />
      </div>
      <div class="min-w-0">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="progress-title" class="font-display text-2xl text-ink sm:text-3xl">{{ heading }}</h2>
            <p class="mt-2 text-mist" aria-live="polite">
              {{ plural(run.sourcesChecked, 'evidence item') }} collected so far. Research continues in the background, so you can leave this page.
            </p>
          </div>
          <button type="button" class="btn-secondary" @click="$emit('cancel')">Cancel research</button>
        </div>

        <ul v-if="target" class="mt-6 space-y-2.5" aria-label="Research steps">
          <li v-for="a in target.areas" :key="a.area" class="flex items-start gap-3">
            <span
              :key="a.status"
              class="step-marker mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold"
              :class="marker(a).cls"
              aria-hidden="true"
            >
              <span v-if="a.status === 'running'" class="size-2 animate-ping rounded-full bg-violet" />
              <template v-else>{{ marker(a).symbol }}</template>
            </span>
            <span>
              <span :class="a.status === 'pending' ? 'text-fog' : 'text-ink'">{{ a.label }}</span>
              <span class="sr-only">: {{ marker(a).text }}</span>
              <span v-if="a.status === 'skipped' || a.status === 'error'" class="block text-sm text-fog">{{ a.reason || marker(a).text }}</span>
            </span>
          </li>
          <li v-for="s in finalSteps" :key="s.label" class="flex items-start gap-3">
            <span class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border" :class="s.active ? 'border-violet' : 'border-line'" aria-hidden="true">
              <span v-if="s.active" class="size-2 animate-ping rounded-full bg-violet" />
            </span>
            <span :class="s.active ? 'text-ink' : 'text-fog'">{{ s.label }}</span>
          </li>
        </ul>

        <div v-if="competitors.length" class="mt-6 border-t border-line pt-4">
          <p class="section-title">Competitors</p>
          <ul class="mt-3 space-y-2">
            <li v-for="c in competitors" :key="c.companyId" class="text-sm">
              <div class="flex justify-between gap-4">
                <span class="text-ink">{{ c.brand }}</span>
                <span class="text-mist">{{ doneCount(c) }} of {{ c.areas.length }} areas</span>
              </div>
              <div class="mt-1 h-1 overflow-hidden rounded-full bg-twilight" aria-hidden="true">
                <div class="h-full bg-violet transition-[width] duration-700 ease-out" :style="{ width: `${(doneCount(c) / (c.areas.length || 1)) * 100}%` }" />
              </div>
            </li>
          </ul>
        </div>

        <p v-if="lastMessage" class="mt-4 text-sm text-fog">{{ lastMessage }}</p>
        <p v-if="run.status === 'queued'" class="mt-4 text-sm text-fog">If this doesn't start within a minute, check that the worker is running (pnpm dev starts it).</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* A step's marker pops once when its state changes (keyed on status). */
.step-marker {
  animation: pop 320ms var(--ease-out);
}
@keyframes pop {
  from {
    transform: scale(0.6);
    opacity: 0.4;
  }
}
</style>
