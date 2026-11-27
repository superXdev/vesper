<script setup lang="ts">
// One research: header with its actions, then the six sections (spec §8).
// Sections slide in the direction of the tab you picked, and the indicator slides with them.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { motion } from 'motion-v'
import { api } from '@/api'
import SiteIcon from '@/components/SiteIcon.vue'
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
  { name: 'content', label: 'Content' },
  { name: 'opportunities', label: 'Opportunities' },
  { name: 'changes', label: 'Changes' },
]

// Direction of travel between sections, for the slide transition.
const direction = ref<'tab-next' | 'tab-prev'>('tab-next')
watch(
  () => route.name,
  (to, from) => {
    const a = tabs.findIndex(t => t.name === from)
    const b = tabs.findIndex(t => t.name === to)
    if (a !== -1 && b !== -1) direction.value = b >= a ? 'tab-next' : 'tab-prev'
  },
)

const r = computed(() => store.research)
const run = computed(() => store.run)
const shown = computed(() => store.shownRun)
const firstRunInProgress = computed(() => store.running && !store.analysis)
const terminalNoResult = computed(() => run.value && !store.running && !run.value.analysis)
/** The target's own favicon from the run on screen (or the one in progress), if its website was read. */
const targetIcon = computed(() => (shown.value ?? run.value)?.progress.find(p => p.role === 'target')?.faviconUrl ?? null)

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

  <div v-else-if="r">
    <header class="rise flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div class="flex min-w-0 items-start gap-4">
        <div class="mt-1 hidden shrink-0 sm:block"><SiteIcon :domain="r.target.domain" :src="targetIcon" :size="56" /></div>
        <div class="min-w-0">
          <nav aria-label="Breadcrumb" class="eyebrow">
            <RouterLink to="/research" class="transition-colors duration-150 hover:text-ink">Research</RouterLink>
            <span aria-hidden="true"> / </span>
            <span>{{ r.target.domain }}</span>
          </nav>
          <h1 class="mt-1 font-display text-4xl text-ink sm:text-5xl">{{ store.target?.brand ?? r.target.name }}</h1>
          <p v-if="r.competitors.length" class="mt-1 text-mist">Compared with {{ r.competitors.map(c => c.name).join(', ') }}</p>
          <p v-if="shown" class="mt-2 text-sm text-fog">
            {{ runStatusLabel[shown.status] }} {{ formatDateTime(shown.finishedAt ?? shown.createdAt) }} · {{ plural(shown.sourcesChecked, 'evidence item') }} · {{ engineLabel(shown.analysis?.generatedBy ?? 'rules') }}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" :disabled="busy || store.running" @click="refresh">{{ store.running ? 'Research running' : 'Refresh research' }}</button>
        <button type="button" class="btn-quiet" :class="r.target.watched ? 'text-violet' : ''" :disabled="busy" :aria-pressed="r.target.watched" @click="toggleWatch">
          {{ r.target.watched ? 'Watching' : 'Watch' }}
        </button>
        <a v-if="shown" :href="api.exportUrl(r.id, 'md', 'brief')" class="btn-quiet" download>Export brief</a>
        <button type="button" class="btn-quiet" :disabled="busy || store.running" @click="remove">Delete</button>
      </div>
    </header>
    <p v-if="actionError" class="mt-3 text-blood" role="alert">{{ actionError }}</p>

    <div class="mt-8">
      <ResearchProgress v-if="firstRunInProgress && run" :run="run" :messages="store.messages" @cancel="cancel" />
      <ResearchProgress v-else-if="store.running && run" :run="run" :messages="store.messages" compact @cancel="cancel" />
    </div>

    <StateBlock
      v-if="terminalNoResult"
      :kind="run!.status === 'cancelled' ? 'empty' : 'error'"
      :title="run!.status === 'cancelled' ? 'This research was cancelled' : 'This research could not finish'"
      :detail="run!.error ?? (run!.status === 'cancelled' ? 'Nothing was analyzed. Start it again when you are ready.' : 'The target website could not be read.')"
    >
      <button type="button" class="btn-primary" :disabled="busy" @click="refresh">Run research again</button>
    </StateBlock>

    <template v-if="store.analysis && shown">
      <nav aria-label="Research sections" class="sticky top-(--header-h) z-20 -mx-4 mt-4 overflow-x-auto border-b border-line bg-night/90 px-4 backdrop-blur-sm sm:mx-0 sm:px-0">
        <ul class="flex min-w-max gap-1">
          <li v-for="t in tabs" :key="t.name" class="relative">
            <RouterLink
              :to="{ name: t.name, params: { id: r.id }, query: route.query }"
              class="flex min-h-11 items-center px-3 text-sm transition-colors duration-150"
              :class="route.name === t.name ? 'text-ink' : 'text-mist hover:text-ink'"
              :aria-current="route.name === t.name ? 'page' : undefined"
            >
              {{ t.label }}
            </RouterLink>
            <motion.span
              v-if="route.name === t.name"
              layout-id="section-indicator"
              class="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-pumpkin"
              :transition="{ type: 'spring', stiffness: 460, damping: 36 }"
              aria-hidden="true"
            />
          </li>
        </ul>
      </nav>
      <div class="mt-8 overflow-x-clip">
        <RouterView v-slot="{ Component }">
          <Transition :name="direction" mode="out-in">
            <component :is="Component" :key="String(route.name)" :run-id="shown.id" />
          </Transition>
        </RouterView>
      </div>
    </template>
  </div>
</template>
