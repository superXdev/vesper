<script setup lang="ts">
// Content: each company's organic posts and videos, most viewed first.
// The ranking comes from the API. Filters narrow it by format and platform without reordering it.
import { computed, ref, watch } from 'vue'
import { motion } from 'motion-v'
import type { CompanyContent } from '@vesper/core/types'
import { api } from '@/api'
import CompanyTabs from '@/components/CompanyTabs.vue'
import ContentCard from '@/components/ContentCard.vue'
import StateBlock from '@/components/StateBlock.vue'
import { useSelectedCompany } from '@/composables'
import { plural } from '@/format'
import { useResearchStore } from '@/stores/research'

const props = defineProps<{ runId: string }>()
const store = useResearchStore()
const { companies, selected } = useSelectedCompany()

const data = ref<CompanyContent[] | null>(null)
const error = ref<string | null>(null)
async function load() {
  error.value = null
  data.value = null
  try {
    data.value = await api.content(props.runId)
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}
watch(() => props.runId, load, { immediate: true })

const PLATFORM: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn' }
type Format = 'all' | 'video' | 'post'
const format = ref<Format>('all')
const platform = ref<string>('all')
const PAGE = 24
const limit = ref(PAGE)

const items = computed(() => data.value?.find(c => c.domain === selected.value?.domain)?.items ?? [])
const byFormat = computed(() => items.value.filter(i => format.value === 'all' || i.kind === format.value))
const shown = computed(() => byFormat.value.filter(i => platform.value === 'all' || i.platform === platform.value))
const formats = computed(() => [
  { id: 'all' as const, label: 'All', n: items.value.length },
  { id: 'video' as const, label: 'Videos', n: items.value.filter(i => i.kind === 'video').length },
  { id: 'post' as const, label: 'Posts', n: items.value.filter(i => i.kind === 'post').length },
])
const platforms = computed(() => {
  const counts = new Map<string, number>()
  for (const i of byFormat.value) counts.set(i.platform, (counts.get(i.platform) ?? 0) + 1)
  return [{ id: 'all', label: 'All platforms', n: byFormat.value.length }, ...[...counts].map(([id, n]) => ({ id, label: PLATFORM[id] ?? id, n }))]
})

// A filter that no longer matches anything (new company, other format) falls back to all.
watch(platforms, list => {
  if (!list.some(p => p.id === platform.value)) platform.value = 'all'
})
watch([() => selected.value?.domain, format, platform], () => (limit.value = PAGE))

/** Why a company has no posts: the scope skipped social, the area failed, or nothing was found. */
const emptyDetail = computed(() => {
  const social = store.shownRun?.progress.find(p => p.domain === selected.value?.domain)?.areas.find(a => a.area === 'social')
  if (!social) return "This research scope doesn't check social channels. Run a full or channels research to collect posts and videos."
  if (social.status === 'error') return `Social channels couldn't be read${social.reason ? `: ${social.reason}` : '.'}`
  return 'No posts or videos were collected. Vesper reads them through Scrape Creators, so without SCRAPECREATORS_API_KEY it only finds account links. The company may also have no public accounts linked from its site.'
})
</script>

<template>
  <div>
    <StateBlock v-if="error" kind="error" title="Couldn't load content" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
    <StateBlock v-else-if="!data" kind="loading" title="Loading posts and videos…" />

    <div v-else-if="selected" :key="selected.domain" class="space-y-8">
      <CompanyTabs :companies="companies" />

      <header class="rise">
        <h2 class="font-display text-3xl text-ink">{{ selected.brand }}'s most viewed content</h2>
        <p class="mt-1 text-sm text-fog">
          Public posts and videos, ranked by views. TikTok and YouTube lists are each account's most popular; Instagram, X and LinkedIn are the most recent posts. Items with no view count come last, by likes.
        </p>
      </header>

      <StateBlock v-if="!items.length" kind="empty" :title="`No posts or videos for ${selected.brand}`" :detail="emptyDetail" />

      <template v-else>
        <div class="rise flex flex-wrap items-center gap-3" style="--i: 1">
          <div class="inline-flex max-w-full flex-wrap gap-1 rounded-card border border-line bg-dusk p-1" role="group" aria-label="Filter by format">
            <button
              v-for="f in formats"
              :key="f.id"
              type="button"
              class="relative min-h-11 rounded-control px-3 text-sm transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50"
              :class="format === f.id ? 'text-ink' : 'text-mist hover:text-ink'"
              :aria-pressed="format === f.id"
              :disabled="!f.n"
              @click="format = f.id"
            >
              <motion.span
                v-if="format === f.id"
                layout-id="content-format"
                class="absolute inset-0 rounded-control border border-edge bg-twilight"
                :transition="{ type: 'spring', stiffness: 420, damping: 34 }"
              />
              <span class="relative">{{ f.label }} <span class="text-fog tabular-nums">{{ f.n }}</span></span>
            </button>
          </div>
          <div v-if="platforms.length > 2" class="inline-flex max-w-full flex-wrap gap-1 rounded-card border border-line bg-dusk p-1" role="group" aria-label="Filter by platform">
            <button
              v-for="p in platforms"
              :key="p.id"
              type="button"
              class="relative min-h-11 rounded-control px-3 text-sm transition-colors duration-150"
              :class="platform === p.id ? 'text-ink' : 'text-mist hover:text-ink'"
              :aria-pressed="platform === p.id"
              @click="platform = p.id"
            >
              <motion.span
                v-if="platform === p.id"
                layout-id="content-platform"
                class="absolute inset-0 rounded-control border border-edge bg-twilight"
                :transition="{ type: 'spring', stiffness: 420, damping: 34 }"
              />
              <span class="relative">{{ p.label }} <span class="text-fog tabular-nums">{{ p.n }}</span></span>
            </button>
          </div>
        </div>

        <ul class="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" :aria-label="`${selected.brand} posts and videos, most viewed first`">
          <li v-for="(item, n) in shown.slice(0, limit)" :key="item.id" class="rise" :style="{ '--i': Math.min(n, 8) + 2 }">
            <ContentCard :item="item" :rank="n + 1" :run-id="runId" :brand="selected.brand" />
          </li>
        </ul>
        <button v-if="shown.length > limit" type="button" class="btn-secondary" @click="limit = shown.length">Show all {{ plural(shown.length, 'item') }}</button>
      </template>
    </div>
  </div>
</template>
