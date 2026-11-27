<script setup lang="ts">
// Opportunity model (spec §17): why it exists, pattern, potential, confidence, effort, experiment, assumptions.
// The featured (top) opportunity is the screen's focal point: pumpkin edge, moonrise glow, primary action.
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { AnimatePresence, motion } from 'motion-v'
import type { Opportunity } from '@vesper/core/types'
import { api } from '@/api'
import EvidenceChips from './EvidenceChips.vue'
import LevelTag from './LevelTag.vue'

const props = defineProps<{ opportunity: Opportunity; runId: string; rank: number; featured?: boolean }>()
const router = useRouter()
// Every card, the top one included, opens collapsed. "See the plan" shows the details.
const expanded = ref(false)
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
const effort = (e: string) => (e === 'high' ? 'High' : e === 'medium' ? 'Medium' : 'Low')
</script>

<template>
  <article class="rise" :class="featured ? 'moonrise' : ''" :style="{ '--i': rank }">
    <div class="card relative p-5 sm:p-6" :class="featured ? 'border-pumpkin/60' : ''">
      <span v-if="featured" class="absolute inset-y-0 left-0 w-1 rounded-l-card bg-pumpkin" aria-hidden="true" />
      <div class="flex items-start gap-4">
        <span
          class="font-display text-3xl leading-none tabular-nums"
          :class="featured ? 'text-pumpkin' : 'text-edge'"
          aria-hidden="true"
        >{{ String(rank).padStart(2, '0') }}</span>
        <div class="min-w-0 flex-1">
          <p class="eyebrow">{{ featured ? 'Top opportunity' : `Opportunity ${rank}` }}</p>
          <h3 class="mt-1 font-display text-xl leading-snug text-ink sm:text-2xl">{{ opportunity.title }}</h3>
          <p class="mt-2 text-mist">{{ opportunity.whyItExists }}</p>

          <div class="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <LevelTag label="Potential" :level="opportunity.potential" />
            <LevelTag label="Confidence" :level="opportunity.confidence" />
            <span class="text-sm text-mist">Effort <span class="font-medium text-ink">{{ effort(opportunity.effort) }}</span></span>
          </div>

          <AnimatePresence :initial="false">
            <motion.div
              v-if="expanded"
              key="plan"
              class="overflow-hidden"
              :initial="{ height: 0, opacity: 0 }"
              :animate="{ height: 'auto', opacity: 1 }"
              :exit="{ height: 0, opacity: 0 }"
              :transition="{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }"
            >
              <div class="mt-5 grid gap-5 border-t border-line pt-5 md:grid-cols-2">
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
                <div v-if="opportunity.assumptions.length" class="md:col-span-2">
                  <p class="text-sm font-medium text-ink">Assumptions</p>
                  <ul class="mt-1 list-disc space-y-1 pl-5 text-sm text-mist">
                    <li v-for="a in opportunity.assumptions" :key="a">{{ a }}</li>
                  </ul>
                </div>
                <p class="inline-flex flex-wrap items-center gap-2 text-sm text-mist md:col-span-2">
                  Evidence <EvidenceChips :refs="opportunity.evidenceRefs" :run-id="runId" :title="opportunity.title" :max="6" />
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          <div class="mt-5 flex flex-wrap items-center gap-2">
            <button v-if="opportunity.id" type="button" :class="featured ? 'btn-primary' : 'btn-secondary'" :disabled="creating" @click="createExperiment">
              {{ creating ? 'Creating…' : 'Create experiment' }}
            </button>
            <button type="button" class="btn-quiet" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? 'Show less' : 'See the plan' }}</button>
          </div>
          <p v-if="error" class="mt-2 text-sm text-blood" role="alert">{{ error }}</p>
        </div>
      </div>
    </div>
  </article>
</template>
