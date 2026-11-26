<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { api } from '@/api'
import ResearchProgress from '@/components/ResearchProgress.vue'
import StateBlock from '@/components/StateBlock.vue'
import { engineLabel, formatDateTime, plural, runStatusLabel } from '@/format'
import { useResearchStore } from '@/stores/research'

const props = defineProps<{ id: string }>()
const store = useResearchStore()
const route = useRoute()
const router = useRouter()
const actionError = ref<string | null>(null)
const busy = ref(false)

watch(() => props.id, id => store.load(id, typeof route.query.run === 'string' ? route.query.run : undefined), { immediate: true })
watch(() => route.query.run, run => typeof run === 'string' && store.load(props.id, run))
onBeforeUnmount(() => store.close())

const tabs = [
  { name: 'overview', label: 'Overview' },
  { name: 'competitors', label: 'Competitors' },
  { name: 'strategy', label: 'Strategy' },
  { name: 'channels', label: 'Channels' },
  { name: 'opportunities', label: 'Opportunities' },
  { name: 'changes', label: 'Changes' },
]

const r = computed(() => store.research)
const run = computed(() => store.run)
const shown = computed(() => store.shownRun)
const firstRunInProgress = computed(() => store.running && !store.analysis)
const terminalNoResult = computed(() => run.value && !store.running && !run.value.analysis)

async function act(fn: () => Promise<unknown>) {
  actionError.value = null
  busy.value = true
  try {
    await fn()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}
const refresh = () => act(() => store.refresh())
const cancel = () => act(() => store.cancel())
async function remove() {
  if (!r.value || !window.confirm(`Delete the research on ${r.value.target.name}? Its runs, evidence and opportunities are removed. Experiments are kept.`)) return
  await act(async () => {
    await api.deleteResearch(r.value!.id)
    await router.push({ name: 'history' })
  })
}
async function toggleWatch() {
  if (!r.value) return
  const next = !r.value.target.watched
  await act(async () => {
    await api.watch(r.value!.target.id, next)
    r.value!.target.watched = next
  })
}
</script>

<template>
  <StateBlock v-if="store.loading && !r" kind="loading" title="Loading research…" />
  <StateBlock v-else-if="store.error" kind="error" title="Couldn't load this research" :detail="store.error">
    <RouterLink to="/research" class="btn-secondary">Back to research</RouterLink>
  </StateBlock>

  <template v-else-if="r">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <p class="text-sm text-fog"><RouterLink to="/research" class="hover:text-ink">Research</RouterLink> / {{ r.target.domain }}</p>
        <h1 class="mt-1 font-display text-3xl text-ink sm:text-4xl">{{ store.target?.brand ?? r.target.name }}</h1>
        <p v-if="r.competitors.length" class="mt-1 text-mist">Compared with {{ r.competitors.map(c => c.name).join(', ') }}</p>
        <p v-if="shown" class="mt-2 text-sm text-fog">
          {{ runStatusLabel[shown.status] }} {{ formatDateTime(shown.finishedAt ?? shown.createdAt) }} · {{ plural(shown.sourcesChecked, 'evidence item') }} · {{ engineLabel(shown.analysis?.generatedBy ?? 'rules') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" :disabled="busy || store.running" @click="refresh">{{ store.running ? 'Research running' : 'Refresh research' }}</button>
        <button type="button" class="btn-quiet" :disabled="busy" :aria-pressed="r.target.watched" @click="toggleWatch">{{ r.target.watched ? 'Watching' : 'Watch' }}</button>
        <button type="button" class="btn-quiet" :disabled="busy || store.running" @click="remove">Delete</button>
      </div>
    </header>
    <p v-if="actionError" class="mt-3 text-blood" role="alert">{{ actionError }}</p>

    <div class="mt-6">
      <ResearchProgress v-if="firstRunInProgress && run" :run="run" :messages="store.messages" @cancel="cancel" />
      <ResearchProgress v-else-if="store.running && run" :run="run" :messages="store.messages" compact @cancel="cancel" />
    </div>

    <StateBlock v-if="terminalNoResult" :kind="run!.status === 'cancelled' ? 'empty' : 'error'" :title="run!.status === 'cancelled' ? 'This research was cancelled' : 'This research could not finish'" :detail="run!.error ?? (run!.status === 'cancelled' ? 'Nothing was analyzed. Start it again when you are ready.' : 'The target website could not be read.')">
      <button type="button" class="btn-primary" :disabled="busy" @click="refresh">Run research again</button>
    </StateBlock>

    <template v-if="store.analysis && shown">
      <nav aria-label="Research sections" class="mt-6 -mx-4 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        <ul class="flex min-w-max gap-1">
          <li v-for="t in tabs" :key="t.name">
            <RouterLink
              :to="{ name: t.name, params: { id: r.id }, query: route.query }"
              class="-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm transition-colors duration-150"
              :class="route.name === t.name ? 'border-violet text-ink' : 'border-transparent text-mist hover:text-ink'"
              :aria-current="route.name === t.name ? 'page' : undefined"
            >
              {{ t.label }}
            </RouterLink>
          </li>
        </ul>
      </nav>
      <div class="mt-8">
        <RouterView :run-id="shown.id" />
      </div>
    </template>
  </template>
</template>
