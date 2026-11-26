<script setup lang="ts">
// First screen (spec §5–6): one field to start, competitors and scope one step deeper.
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { Scope } from '@vesper/core/types'
import { api, type ProvidersResponse } from '@/api'
import { scopeLabel } from '@/format'

const MAX = 4
const router = useRouter()
const target = ref('')
const competitors = ref<string[]>([])
const scope = ref<Scope>('full')
const aiProvider = ref<string>('')
const showCompetitors = ref(false)
const showAdvanced = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)
const providers = ref<ProvidersResponse | null>(null)

onMounted(async () => {
  providers.value = await api.providers().catch(() => null)
})

const scopes: Scope[] = ['full', 'strategy', 'channels', 'seo_content', 'ads_creative', 'pricing_positioning']
const canAdd = computed(() => competitors.value.length < MAX)

async function addCompetitor() {
  if (!canAdd.value) return
  competitors.value.push('')
  showCompetitors.value = true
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
      competitors: competitors.value.map(c => c.trim()).filter(Boolean),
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
</script>

<template>
  <div class="mx-auto max-w-2xl pt-6 sm:pt-12">
    <h1 class="font-display text-4xl leading-tight text-ink sm:text-5xl">Understand your competitors.</h1>
    <p class="mt-4 text-lg text-mist">Find out how they grow, what changed, and where the opportunities are.</p>

    <form class="mt-10 space-y-6" novalidate @submit.prevent="submit">
      <div>
        <label for="target" class="field-label">Company website</label>
        <div class="flex flex-col gap-3 sm:flex-row">
          <input id="target" v-model="target" class="input text-base" type="text" inputmode="url" autocomplete="url" placeholder="stripe.com" :aria-invalid="Boolean(error)" aria-describedby="target-hint form-error" />
          <button type="submit" class="btn-primary shrink-0 px-6 text-base" :disabled="submitting">{{ submitting ? 'Starting…' : 'Analyze company' }}</button>
        </div>
        <p id="target-hint" class="mt-2 text-sm text-fog">Vesper reads public information only: the website, pricing, sitemap, archives and public listings.</p>
      </div>

      <div>
        <div v-if="showCompetitors && competitors.length" class="space-y-2">
          <p class="field-label">Compare against competitors</p>
          <div v-for="(_, i) in competitors" :key="i" class="flex gap-2">
            <label :for="`competitor-${i}`" class="sr-only">Competitor {{ i + 1 }}</label>
            <input :id="`competitor-${i}`" v-model="competitors[i]" class="input" type="text" inputmode="url" placeholder="Competitor website" />
            <button type="button" class="btn-quiet shrink-0" :aria-label="`Remove competitor ${i + 1}`" @click="competitors.splice(i, 1)">Remove</button>
          </div>
        </div>
        <button v-if="canAdd" type="button" class="btn-quiet -ml-3 mt-1" @click="addCompetitor">+ Add competitor</button>
        <p v-else class="mt-2 text-sm text-fog">Up to {{ MAX }} competitors per research.</p>
      </div>

      <div class="border-t border-line pt-4">
        <button type="button" class="btn-quiet -ml-3" :aria-expanded="showAdvanced" aria-controls="advanced" @click="showAdvanced = !showAdvanced">
          {{ showAdvanced ? 'Hide advanced options' : 'Advanced options' }}
        </button>
        <div v-if="showAdvanced" id="advanced" class="mt-4 space-y-6">
          <fieldset>
            <legend class="field-label">What would you like to understand?</legend>
            <div class="grid gap-2 sm:grid-cols-2">
              <label v-for="s in scopes" :key="s" class="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 transition-colors duration-150" :class="scope === s ? 'border-violet bg-twilight' : 'border-line hover:bg-twilight'">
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
      </div>

      <p id="form-error" class="text-blood" role="alert">{{ error }}</p>
    </form>
  </div>
</template>
