<script setup lang="ts">
// First screen (spec §5–6): one field to start. Vesper then suggests the closest competitors and the
// user picks who to compare; scope sits one step deeper.
// Focal point: the URL field under the ghost's moonrise. Recent research sits below as a way back in.
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import { AnimatePresence, motion } from 'motion-v'
import type { ResearchSummary, Scope } from '@vesper/core/types'
import { api, type ProvidersResponse } from '@/api'
import VesperGhost from '@/components/VesperGhost.vue'
import { relativeTime, runStatusLabel, scopeLabel } from '@/format'

const MAX = 4
/** Suggestions checked by default: enough for a useful comparison, leaving room for one of the user's own. */
const PRESELECT = 3
const scopes: Scope[] = ['full', 'strategy', 'channels', 'seo_content', 'ads_creative', 'pricing_positioning']
const router = useRouter()
const target = ref('')
// Advanced options are remembered in this browser once the user changes them ('' engine = server default).
const scope = useLocalStorage<Scope>('vesper:scope', 'full', { writeDefaults: false })
const aiProvider = useLocalStorage<string>('vesper:engine', '', { writeDefaults: false })
if (!scopes.includes(scope.value)) scope.value = 'full'
const showAdvanced = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)
const providers = ref<ProvidersResponse | null>(null)
const recent = ref<ResearchSummary[]>([])

// Competitor picking: suggestions plus any the user adds, and the domains they chose.
type Option = { domain: string; name: string; reason?: string }
const discoveredFor = ref('')
const discovering = ref(false)
const options = ref<Option[]>([])
const selected = ref<string[]>([])
const note = ref<string | null>(null)
const custom = ref('')
const customError = ref<string | null>(null)
let controller: AbortController | null = null

onMounted(async () => {
  const [p, r] = await Promise.all([api.providers().catch(() => null), api.listResearch().catch(() => [])])
  providers.value = p
  recent.value = r.slice(0, 4)
  // A remembered engine that is no longer set up on this server falls back to the default.
  if (p && aiProvider.value && !p.providers.some(x => x.id === aiProvider.value && x.available)) aiProvider.value = ''
})

/** Remembered choices differ from the defaults: say so, since the panel starts closed. */
const customized = computed(() => scope.value !== 'full' || aiProvider.value !== '')
const advancedSummary = computed(() =>
  [scope.value !== 'full' ? scopeLabel[scope.value] : null, aiProvider.value ? (providers.value?.providers.find(p => p.id === aiProvider.value)?.label ?? aiProvider.value) : null]
    .filter(Boolean)
    .join(' · '),
)
function resetAdvanced() {
  scope.value = 'full'
  aiProvider.value = ''
}

/** Suggestions are shown for the current target (editing the target starts over). */
const discovered = computed(() => !discovering.value && discoveredFor.value !== '' && discoveredFor.value === target.value.trim())
const full = computed(() => selected.value.length >= MAX)

watch(target, value => {
  if (value.trim() === discoveredFor.value) return
  controller?.abort()
  controller = null
  discovering.value = false
  discoveredFor.value = ''
  options.value = []
  selected.value = []
  note.value = null
})

/** "https://www.Adyen.com/en/" → "adyen.com". The API does the real validation. */
const bareDomain = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0] ?? ''

async function discover() {
  controller?.abort()
  const ctl = (controller = new AbortController())
  const value = target.value.trim()
  discoveredFor.value = value
  discovering.value = true
  note.value = null
  error.value = null
  try {
    const res = await api.suggestCompetitors({ target: value, aiProvider: aiProvider.value || undefined }, ctl.signal)
    if (ctl.signal.aborted) return
    options.value = res.suggestions.map(s => ({ domain: s.domain, name: s.name, reason: s.reason }))
    selected.value = res.suggestions.slice(0, PRESELECT).map(s => s.domain)
    note.value = res.note ?? null
  } catch (err) {
    if (ctl.signal.aborted) return
    discoveredFor.value = ''
    error.value = err instanceof Error ? err.message : String(err)
    document.getElementById('target')?.focus()
  } finally {
    if (controller === ctl) discovering.value = false
  }
}

/** Stop waiting for suggestions and pick competitors by hand. */
function skipDiscovery() {
  controller?.abort()
  controller = null
  discovering.value = false
  note.value = null
}

function toggle(domain: string) {
  const i = selected.value.indexOf(domain)
  if (i >= 0) selected.value.splice(i, 1)
  else if (!full.value) selected.value.push(domain)
}

function addCustom() {
  customError.value = null
  const domain = bareDomain(custom.value)
  if (!domain) return
  if (!domain.includes('.')) {
    customError.value = 'Enter a website, for example adyen.com.'
    return
  }
  if (domain === bareDomain(target.value)) {
    customError.value = 'That is the company you are researching.'
    return
  }
  if (!options.value.some(o => o.domain === domain)) options.value.push({ domain, name: domain })
  if (!selected.value.includes(domain)) {
    if (full.value) {
      customError.value = `Up to ${MAX} competitors per research. Unselect one first.`
      return
    }
    selected.value.push(domain)
  }
  custom.value = ''
}

async function submit() {
  error.value = null
  if (!target.value.trim()) {
    error.value = 'Enter a company website, for example stripe.com.'
    document.getElementById('target')?.focus()
    return
  }
  if (!discovered.value) {
    if (!discovering.value) await discover()
    return
  }
  submitting.value = true
  try {
    const { researchId } = await api.createResearch({
      target: target.value.trim(),
      // Keep the list order (most direct first): it decides the B–E evidence prefixes.
      competitors: options.value.map(o => o.domain).filter(d => selected.value.includes(d)),
      scope: scope.value,
      aiProvider: aiProvider.value || undefined,
    })
    await router.push({ name: 'overview', params: { id: researchId } })
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  } finally {
    submitting.value = false
  }
}
const statusClass = (s?: string) => (s === 'completed' ? 'text-moss' : s === 'partial' ? 'text-wax' : s === 'failed' ? 'text-blood' : 'text-mist')
</script>

<template>
  <div>
  <div class="mx-auto max-w-2xl pt-2 sm:pt-8">
    <div class="moonrise rise mx-auto mb-8 w-fit">
      <VesperGhost :size="112" :mood="discovering ? 'searching' : 'idle'" />
    </div>
    <h1 class="rise text-center font-display text-4xl leading-tight text-ink sm:text-6xl" style="--i: 1">Understand your competitors.</h1>
    <p class="rise mx-auto mt-4 max-w-lg text-center text-lg text-mist" style="--i: 2">Find out how they grow, what changed, and where the opportunities are.</p>

    <form class="rise mt-10 space-y-6" style="--i: 3" novalidate @submit.prevent="submit">
      <div>
        <label for="target" class="field-label">Company website</label>
        <div class="flex flex-col gap-3 rounded-card border border-line bg-dusk p-2 transition-[border-color] duration-150 focus-within:border-edge sm:flex-row">
          <input
            id="target"
            v-model="target"
            class="input border-transparent bg-transparent text-base focus:shadow-none"
            type="text"
            inputmode="url"
            autocomplete="url"
            placeholder="stripe.com"
            :aria-invalid="Boolean(error)"
            aria-describedby="target-hint form-error"
          />
          <button type="submit" class="btn-primary shrink-0 px-6 text-base" :disabled="submitting || discovering">
            {{ submitting ? 'Starting…' : discovering ? 'Finding competitors…' : discovered ? 'Analyze company' : 'Find competitors' }}
          </button>
        </div>
        <p id="target-hint" class="mt-2 text-sm text-fog">Vesper suggests the closest competitors, then you choose who to compare. It reads public information only: the website, pricing, sitemap, archives and public listings.</p>
      </div>

      <section v-if="discovering || discovered" aria-labelledby="competitors-title" aria-live="polite">
        <div class="flex items-baseline justify-between gap-4">
          <p id="competitors-title" class="field-label">Compare against competitors</p>
          <p v-if="discovered" class="text-sm text-fog">{{ selected.length }} of {{ MAX }} selected</p>
        </div>

        <div v-if="discovering" role="status">
          <p class="flex flex-wrap items-center gap-x-2 text-sm text-mist">
            Looking for the closest competitors of {{ discoveredFor }}…
            <button type="button" class="btn-quiet -ml-1 min-h-9" @click="skipDiscovery">Skip and add them myself</button>
          </p>
          <div class="mt-2 grid gap-2 sm:grid-cols-2" aria-hidden="true">
            <div v-for="n in 4" :key="n" class="h-20 animate-pulse rounded-control border border-line bg-dusk" />
          </div>
        </div>

        <template v-else>
          <TransitionGroup v-if="options.length" name="item" tag="ul" class="grid gap-2 sm:grid-cols-2">
            <li v-for="o in options" :key="o.domain">
              <label
                class="flex h-full items-start gap-3 rounded-control border p-3 transition-colors duration-150"
                :class="[
                  selected.includes(o.domain) ? 'border-violet bg-twilight' : 'border-line',
                  !selected.includes(o.domain) && full ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-twilight',
                ]"
              >
                <input
                  type="checkbox"
                  class="mt-1 accent-violet"
                  :checked="selected.includes(o.domain)"
                  :disabled="!selected.includes(o.domain) && full"
                  @change="toggle(o.domain)"
                />
                <span class="min-w-0">
                  <span class="block text-sm font-medium text-ink">{{ o.name }} <span v-if="o.name !== o.domain" class="font-normal text-fog">{{ o.domain }}</span></span>
                  <span v-if="o.reason" class="mt-0.5 block text-sm text-mist">{{ o.reason }}</span>
                </span>
              </label>
            </li>
          </TransitionGroup>
          <p v-if="note" class="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-fog">
            {{ note }}
            <button v-if="!options.length" type="button" class="btn-quiet -ml-1 min-h-9" @click="discover">Find again</button>
          </p>

          <div class="mt-3 flex gap-2">
            <label for="custom-competitor" class="sr-only">Add a competitor website</label>
            <input
              id="custom-competitor"
              v-model="custom"
              class="input"
              type="text"
              inputmode="url"
              placeholder="Add another competitor, for example adyen.com"
              :aria-invalid="Boolean(customError)"
              aria-describedby="custom-hint"
              @keydown.enter.prevent="addCustom"
            />
            <button type="button" class="btn-secondary shrink-0" :disabled="!custom.trim()" @click="addCustom">Add</button>
          </div>
          <p id="custom-hint" class="mt-2 text-sm" :class="customError ? 'text-blood' : 'text-fog'">
            {{ customError ?? (full ? `Up to ${MAX} competitors per research. Unselect one to pick another.` : 'Pick up to ' + MAX + ', or none to analyze the company on its own.') }}
          </p>
        </template>
      </section>

      <div class="border-t border-line pt-4">
        <div class="flex flex-wrap items-center gap-x-2">
          <button type="button" class="btn-quiet -ml-3" :aria-expanded="showAdvanced" aria-controls="advanced" @click="showAdvanced = !showAdvanced">
            {{ showAdvanced ? 'Hide advanced options' : 'Advanced options' }}
          </button>
          <template v-if="customized">
            <span v-if="!showAdvanced" class="text-sm text-fog">{{ advancedSummary }}</span>
            <button type="button" class="btn-quiet min-h-9" @click="resetAdvanced">Reset to defaults</button>
          </template>
        </div>
        <AnimatePresence :initial="false">
          <motion.div
            v-if="showAdvanced"
            id="advanced"
            key="advanced"
            class="overflow-hidden"
            :initial="{ height: 0, opacity: 0 }"
            :animate="{ height: 'auto', opacity: 1 }"
            :exit="{ height: 0, opacity: 0 }"
            :transition="{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }"
          >
            <div class="space-y-6 pt-4">
              <fieldset>
                <legend class="field-label">What would you like to understand?</legend>
                <div class="grid gap-2 sm:grid-cols-2">
                  <label
                    v-for="s in scopes"
                    :key="s"
                    class="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 transition-colors duration-150"
                    :class="scope === s ? 'border-violet bg-twilight' : 'border-line hover:bg-twilight'"
                  >
                    <input v-model="scope" type="radio" name="scope" :value="s" class="accent-violet" />
                    <span class="text-sm text-ink">{{ scopeLabel[s] }}</span>
                  </label>
                </div>
              </fieldset>
              <div>
                <label for="engine" class="field-label">Analysis engine</label>
                <select id="engine" v-model="aiProvider" class="input">
                  <option value="">Default ({{ providers?.providers.find(p => p.id === providers?.default)?.label ?? 'from server settings' }})</option>
                  <option v-for="p in providers?.providers ?? []" :key="p.id" :value="p.id" :disabled="!p.available">{{ p.label }}{{ p.available ? '' : ' (not set up)' }}</option>
                </select>
                <p class="mt-2 text-sm text-fog">AI adds deeper positioning analysis. Every AI claim must cite collected evidence or it is discarded. Your choices here are remembered in this browser.</p>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <p id="form-error" class="text-blood" role="alert">{{ error }}</p>
    </form>
  </div>

  <section v-if="recent.length" class="mx-auto mt-10 max-w-4xl" aria-labelledby="recent">
    <div class="flex items-baseline justify-between gap-4">
      <h2 id="recent" class="section-title">Pick up where you left off</h2>
      <RouterLink to="/research" class="link text-sm">All research</RouterLink>
    </div>
    <ul class="mt-4 grid gap-3 sm:grid-cols-2">
      <li v-for="(r, n) in recent" :key="r.id" class="rise" :style="{ '--i': n + 4 }">
        <RouterLink v-lantern :to="{ name: 'overview', params: { id: r.id } }" class="card lantern block h-full p-4">
          <p class="font-medium text-ink">{{ r.target.name }} <span class="font-normal text-fog">{{ r.target.domain }}</span></p>
          <p class="mt-1 truncate text-sm text-mist">
            {{ scopeLabel[r.scope] }}<template v-if="r.competitors.length"> · vs {{ r.competitors.map(c => c.name).join(', ') }}</template>
          </p>
          <p class="mt-2 text-sm"><span :class="statusClass(r.latestRun?.status)">{{ r.latestRun ? runStatusLabel[r.latestRun.status] : 'Not started' }}</span> <span class="text-fog">· {{ relativeTime(r.latestRun?.createdAt ?? r.createdAt) }}</span></p>
        </RouterLink>
      </li>
    </ul>
  </section>
  </div>
</template>
