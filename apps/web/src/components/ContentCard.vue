<script setup lang="ts">
// One organic post or video: preview, view count first, then engagement, then the link out.
// Previews and videos are hotlinked from platform CDNs. Those URLs are signed and expire,
// so a failed image or video falls back to a note and the link to the original.
import { computed, ref } from 'vue'
import type { ContentItem } from '@vesper/core/types'
import EvidenceChips from '@/components/EvidenceChips.vue'
import { compact, formatDate, safeUrl } from '@/format'

const props = defineProps<{ item: ContentItem; rank: number; runId: string; brand: string }>()

const PLATFORM: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn' }
/** Tags folded into the format label, or implied by the ranking, are not repeated as pills. */
const HIDDEN_TAGS = new Set(['top', 'company page', 'reel', 'image', 'carousel', 'short', 'long-form'])

const href = computed(() => safeUrl(props.item.url))
const thumb = computed(() => safeUrl(props.item.thumb))
const video = computed(() => safeUrl(props.item.video))
const platform = computed(() => PLATFORM[props.item.platform] ?? props.item.platform)
const wide = computed(() => props.item.platform === 'youtube' || props.item.platform === 'x')
const format = computed(() => {
  const tags = props.item.tags ?? []
  if (props.item.kind === 'video') return tags.includes('reel') ? 'Reel' : tags.includes('short') ? 'Short' : 'Video'
  return tags.includes('carousel') ? 'Carousel' : tags.includes('image') ? 'Image post' : 'Post'
})
const tags = computed(() => (props.item.tags ?? []).filter(t => !HIDDEN_TAGS.has(t)))

const num = (v?: number | null) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const views = computed(() => num(props.item.metrics?.views))
const stats = computed(() =>
  [
    { n: num(props.item.metrics?.likes), label: 'likes' },
    { n: num(props.item.metrics?.comments), label: 'comments' },
    { n: num(props.item.metrics?.shares), label: props.item.platform === 'x' ? 'reposts' : 'shares' },
  ].filter((s): s is { n: number; label: string } => s.n !== undefined),
)

const playing = ref(false)
const thumbFailed = ref(false)
const videoFailed = ref(false)
const label = computed(() => `${props.brand} ${platform.value} ${format.value.toLowerCase()} #${props.rank}`)
</script>

<template>
  <article class="card flex flex-col overflow-hidden">
    <div v-if="thumb || video" class="relative overflow-hidden border-b border-line bg-twilight" :class="wide ? 'aspect-video' : 'aspect-[4/5]'">
      <video v-if="playing && video && !videoFailed" :src="video" :poster="thumbFailed ? undefined : thumb" controls autoplay playsinline class="size-full bg-night object-contain" @error="videoFailed = true" />
      <template v-else>
        <img v-if="thumb && !thumbFailed" :src="thumb" :alt="`Preview of ${label}`" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="size-full object-cover" @error="thumbFailed = true" />
        <p v-if="(!video || videoFailed) && (videoFailed || thumbFailed || !thumb)" class="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-fog">
          {{ videoFailed ? 'The video link has expired.' : 'The preview has expired.' }}
          <template v-if="href"> Open the original to {{ item.kind === 'video' ? 'watch' : 'see' }} it.</template>
        </p>
        <button
          v-if="video && !videoFailed"
          type="button"
          class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-night/0 transition-colors duration-150 hover:bg-night/30"
          :aria-label="`Play ${label}`"
          @click="playing = true"
        >
          <span class="flex size-12 items-center justify-center rounded-full bg-night/80 text-ink" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="ml-0.5 size-5 fill-current"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <span v-if="thumbFailed || !thumb" class="text-sm text-fog" aria-hidden="true">No preview image</span>
        </button>
        <a v-else-if="href && thumb && !thumbFailed" :href="href" target="_blank" rel="noopener noreferrer" class="absolute inset-0" :aria-label="`Open ${label} on ${platform}`" />
      </template>
      <span class="pointer-events-none absolute top-2 left-2 rounded-control bg-night/85 px-1.5 py-0.5 text-xs font-medium text-ink tabular-nums">#{{ rank }}</span>
    </div>

    <div class="flex flex-1 flex-col gap-2 p-4">
      <p class="flex flex-wrap items-center gap-x-2 text-sm text-fog">
        <span v-if="!thumb && !video" class="font-medium text-ink tabular-nums">#{{ rank }}</span>
        <span class="text-mist">{{ platform }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ format }}</span>
      </p>

      <p class="text-ink">
        <span class="font-display text-2xl tabular-nums">{{ views !== undefined ? compact(views) : '—' }}</span>
        <span class="ml-1 text-sm text-mist">{{ views !== undefined ? 'views' : 'views not shown by the platform' }}</span>
      </p>
      <p v-if="stats.length" class="flex flex-wrap gap-x-3 text-sm text-mist tabular-nums">
        <span v-for="s in stats" :key="s.label">{{ compact(s.n) }} {{ s.label }}</span>
      </p>

      <h3 v-if="item.title" class="line-clamp-2 font-medium text-ink">{{ item.title }}</h3>
      <p v-if="item.text" class="line-clamp-4 text-sm break-words text-mist">{{ item.text }}</p>

      <ul v-if="tags.length" class="flex flex-wrap gap-1" aria-label="Tags">
        <li v-for="t in tags" :key="t" class="rounded-control border border-line px-1.5 py-0.5 text-xs text-mist">{{ t }}</li>
      </ul>

      <div class="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-sm text-fog">
        <span class="min-w-0 truncate">
          <template v-if="item.author">{{ item.author }}</template>
          <template v-if="item.author && item.date"> · </template>
          <time v-if="item.date" :datetime="item.date">{{ formatDate(`${item.date}T12:00:00Z`) }}</time>
        </span>
        <span class="flex items-center gap-2">
          <EvidenceChips v-if="item.evidence" :refs="[item.evidence]" :run-id="runId" :title="`${brand}: ${platform}`" />
          <a v-if="href" :href="href" target="_blank" rel="noopener noreferrer" class="link">Open<span class="sr-only"> {{ label }} on {{ platform }}</span> ↗</a>
        </span>
      </div>
    </div>
  </article>
</template>
