<script setup lang="ts">
// First screen (spec §5–6): one field to start, competitors and scope one step deeper.
// Focal point: the URL field under the ghost's moonrise. Recent research sits below as a way back in.
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { AnimatePresence, motion } from 'motion-v'
import type { ResearchSummary, Scope } from '@vesper/core/types'
import { api, type ProvidersResponse } from '@/api'
import VesperGhost from '@/components/VesperGhost.vue'
import { relativeTime, runStatusLabel, scopeLabel } from '@/format'

const MAX = 4
const router = useRouter()
const target = ref('')
const competitors = ref<{ id: number; value: string }[]>([])
const scope = ref<Scope>('full')
const aiProvider = ref<string>('')
const showAdvanced = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)
const providers = ref<ProvidersResponse | null>(null)
const recent = ref<ResearchSummary[]>([])
let nextId = 0

onMounted(async () => {
  const [p, r] = await Promise.all([api.providers().catch(() => null), api.listResearch().catch(() => [])])
  providers.value = p
  recent.value = r.slice(0, 4)
})

const scopes: Scope[] = ['full', 'strategy', 'channels', 'seo_content', 'ads_creative', 'pricing_positioning']
const canAdd = computed(() => competitors.value.length < MAX)

async function addCompetitor() {
  if (!canAdd.value) return
  competitors.value.push({ id: nextId++, value: '' })
  // Focus the new field as soon as it renders, so typing goes where the user expects.
  await nextTick()
  document.getElementById(`competitor-${competitors.value.length - 1}`)?.focus()
}

async function submit() {
  error.value = null
  if (!target.value.trim()) {
    error.value = 'Enter a company website, for example stripe.com.'
    document.getElementById('target')?.focus()
    return
  }
  submitting.value = true
  try {
    const { researchId } = await api.createResearch({
      target: target.value.trim(),
      competitors: competitors.value.map(c => c.value.trim()).filter(Boolean),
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
      <VesperGhost :size="112" />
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
          <button type="submit" class="btn-primary shrink-0 px-6 text-base" :disabled="submitting">{{ submitting ? 'Starting…' : 'Analyze company' }}</button>
        </div>
        <p id="target-hint" class="mt-2 text-sm text-fog">Vesper reads public information only: the website, pricing, sitemap, archives and public listings.</p>
      </div>

      <div>
        <p v-if="competitors.length" class="field-label">Compare against competitors</p>
        <TransitionGroup name="item" tag="div" class="space-y-2">
          <div v-for="(c, i) in competitors" :key="c.id" class="flex gap-2">
            <label :for="`competitor-${i}`" class="sr-only">Competitor {{ i + 1 }}</label>
            <input :id="`competitor-${i}`" v-model="c.value" class="input" type="text" inputmode="url" placeholder="Competitor website" />
            <button type="button" class="btn-quiet shrink-0" :aria-label="`Remove competitor ${i + 1}`" @click="competitors.splice(i, 1)">Remove</button>
          </div>
        </TransitionGroup>
        <button v-if="canAdd" type="button" class="btn-quiet -ml-3 mt-1" @click="addCompetitor">+ Add competitor</button>
        <p v-else class="mt-2 text-sm text-fog">Up to {{ MAX }} competitors per research.</p>
      </div>

      <div class="border-t border-line pt-4">
        <button type="button" class="btn-quiet -ml-3" :aria-expanded="showAdvanced" aria-controls="advanced" @click="showAdvanced = !showAdvanced">
          {{ showAdvanced ? 'Hide advanced options' : 'Advanced options' }}
        </button>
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
                <p class="mt-2 text-sm text-fog">AI adds deeper positioning analysis. Every AI claim must cite collected evidence or it is discarded.</p>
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
