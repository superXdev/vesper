<script setup lang="ts">
// Opportunity model (spec §17): why it exists, pattern, potential, confidence, effort, experiment, assumptions.
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import type { Opportunity } from '@vesper/core/types'
import { api } from '@/api'
import EvidenceChips from './EvidenceChips.vue'
import LevelTag from './LevelTag.vue'

const props = defineProps<{ opportunity: Opportunity; runId: string; rank: number; featured?: boolean }>()
const router = useRouter()
const expanded = ref(props.featured ?? false)
const creating = ref(false)
const error = ref<string | null>(null)

async function createExperiment() {
  if (!props.opportunity.id) return
  creating.value = true
  error.value = null
  try {
    const e = await api.experimentFromOpportunity(props.opportunity.id)
    await router.push({ name: 'experiments', hash: `#${e.id}` })
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <article class="card p-5" :class="featured ? 'border-l-4 border-l-pumpkin' : ''">
    <p class="text-sm text-fog">Opportunity {{ rank }}</p>
    <h3 class="mt-1 font-display text-xl leading-snug text-ink">{{ opportunity.title }}</h3>
    <p class="mt-2 text-mist">{{ opportunity.whyItExists }}</p>

    <div class="mt-4 flex flex-wrap gap-x-5 gap-y-2">
      <LevelTag label="Potential" :level="opportunity.potential" />
      <LevelTag label="Confidence" :level="opportunity.confidence" />
      <span class="text-sm text-mist">Effort <span class="font-medium text-ink">{{ opportunity.effort === 'high' ? 'High' : opportunity.effort === 'medium' ? 'Medium' : 'Low' }}</span></span>
    </div>

    <div v-if="expanded" class="mt-5 space-y-4 border-t border-line pt-4">
      <div>
        <p class="text-sm font-medium text-ink">Market pattern</p>
        <p class="mt-1 text-mist">{{ opportunity.marketPattern }}</p>
      </div>
      <div>
        <p class="text-sm font-medium text-ink">Suggested experiment</p>
        <p class="mt-1 text-ink">{{ opportunity.suggestedExperiment.title }}</p>
        <p class="mt-1 text-sm text-mist">{{ opportunity.suggestedExperiment.hypothesis }}</p>
        <p class="mt-2 text-sm text-fog">
          {{ opportunity.suggestedExperiment.durationDays }} days · Measure: {{ opportunity.suggestedExperiment.metrics.join(', ') }}
        </p>
      </div>
      <div v-if="opportunity.assumptions.length">
        <p class="text-sm font-medium text-ink">Assumptions</p>
        <ul class="mt-1 list-disc space-y-1 pl-5 text-sm text-mist">
          <li v-for="a in opportunity.assumptions" :key="a">{{ a }}</li>
        </ul>
      </div>
      <p class="inline-flex items-center gap-2 text-sm text-mist">
        Evidence <EvidenceChips :refs="opportunity.evidenceRefs" :run-id="runId" :title="opportunity.title" :max="6" />
      </p>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-2">
      <button v-if="opportunity.id" type="button" :class="featured ? 'btn-primary' : 'btn-secondary'" :disabled="creating" @click="createExperiment">
        {{ creating ? 'Creating…' : 'Create experiment' }}
      </button>
      <button type="button" class="btn-quiet" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? 'Show less' : 'See the plan' }}</button>
    </div>
    <p v-if="error" class="mt-2 text-sm text-blood" role="alert">{{ error }}</p>
  </article>
</template>
