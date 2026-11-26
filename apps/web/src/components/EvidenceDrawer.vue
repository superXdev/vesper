<script setup lang="ts">
// Level 3 of progressive disclosure: source, URL, captured date, freshness, reliability, data.
import { nextTick, ref, watch } from 'vue'
import { useEvidenceStore } from '@/stores/evidence'
import { formatDate, levelLabel, plural, safeUrl } from '@/format'

const ev = useEvidenceStore()
const panel = ref<HTMLElement | null>(null)
const openDetails = ref<Record<string, boolean>>({})

watch(
  () => ev.open,
  async open => {
    if (!open) return
    openDetails.value = {}
    await nextTick()
    panel.value?.focus()
  },
)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') ev.hide()
  // Keep Tab inside the dialog while it's open.
  if (e.key === 'Tab' && panel.value) {
    const f = panel.value.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')
    const first = f[0]
    const last = f[f.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

const freshness = (days: number) => (days === 0 ? 'Captured today' : days === 1 ? 'Captured yesterday' : `Captured ${days} days ago`)
const pretty = (d: unknown) => JSON.stringify(d, null, 2)
</script>

<template>
  <Teleport to="body">
    <div v-if="ev.open" class="fixed inset-0 z-40 flex justify-end" @keydown="onKey">
      <div class="absolute inset-0 bg-night/70" aria-hidden="true" @click="ev.hide()" />
      <aside
        ref="panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-title"
        tabindex="-1"
        class="drawer relative flex h-full w-full max-w-xl flex-col border-l border-line bg-dusk shadow-2xl shadow-black/60 focus:outline-none"
      >
        <header class="flex items-start justify-between gap-4 border-b border-line p-5">
          <div>
            <p class="text-sm text-fog">Why we think this</p>
            <h2 id="evidence-title" class="mt-1 font-display text-xl text-ink">{{ ev.title }}</h2>
            <p v-if="ev.items.length" class="mt-1 text-sm text-mist">Supported by {{ plural(ev.items.length, 'evidence item') }}</p>
          </div>
          <button type="button" class="btn-quiet shrink-0" @click="ev.hide()">Close</button>
        </header>

        <div class="flex-1 overflow-y-auto p-5">
          <p v-if="ev.loading" class="text-mist" role="status">Loading evidence…</p>
          <p v-else-if="ev.error" class="text-blood" role="alert">{{ ev.error }}</p>
          <ol v-else class="space-y-4">
            <li v-for="item in ev.items" :key="item.ref" class="rounded-card border border-line bg-night p-4">
              <div class="flex flex-wrap items-center gap-2 text-sm">
                <span class="rounded-control border border-line bg-twilight px-1.5 font-mono text-xs text-ink">{{ item.ref }}</span>
                <span class="font-medium text-ink">{{ item.brand }}</span>
                <span class="text-fog">·</span>
                <span class="text-mist">{{ item.method }}</span>
              </div>
              <p class="mt-3 text-ink">{{ item.title }}</p>
              <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt class="text-fog">Type</dt>
                <dd class="text-mist">{{ item.kind === 'observation' ? 'Observed directly' : 'Computed from observations' }}</dd>
                <dt class="text-fog">Reliability</dt>
                <dd class="text-mist">{{ levelLabel(item.reliability) }}</dd>
                <dt class="text-fog">Captured</dt>
                <dd class="text-mist">{{ formatDate(item.observedAt) }} ({{ freshness(item.ageDays).toLowerCase() }})</dd>
              </dl>
              <div class="mt-3 flex flex-wrap gap-2">
                <a v-if="safeUrl(item.url)" :href="safeUrl(item.url)" target="_blank" rel="noopener noreferrer nofollow" class="btn-secondary min-h-9 text-xs">Open original</a>
                <button type="button" class="btn-quiet min-h-9 text-xs" :aria-expanded="Boolean(openDetails[item.ref])" @click="openDetails[item.ref] = !openDetails[item.ref]">
                  {{ openDetails[item.ref] ? 'Hide research details' : 'Show research details' }}
                </button>
              </div>
              <pre v-if="openDetails[item.ref]" class="mt-3 max-h-80 overflow-auto rounded-control bg-twilight p-3 font-mono text-xs leading-relaxed text-mist">{{ pretty(item.data) }}</pre>
            </li>
          </ol>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
/* DESIGN.md: the drawer slides in (200ms), the only elevated surface. */
.drawer {
  animation: slide-in 200ms ease-out;
}
@keyframes slide-in {
  from {
    transform: translateX(24px);
    opacity: 0;
  }
}
</style>
