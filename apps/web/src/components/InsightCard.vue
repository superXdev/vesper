<script setup lang="ts">
// Standard insight format (spec §12): business answer, why it matters, evidence, confidence.
// The explanation unfolds in place (height animates) so the reader keeps their spot.
import { ref } from 'vue'
import { AnimatePresence, motion } from 'motion-v'
import type { Insight } from '@vesper/core/types'
import { categoryLabel, kindLabel } from '@/format'
import EvidenceChips from './EvidenceChips.vue'
import LevelTag from './LevelTag.vue'
import { useEvidenceStore } from '@/stores/evidence'

const props = defineProps<{ insight: Insight; runId: string; brand?: string; index?: number }>()
const expanded = ref(false)
const evidence = useEvidenceStore()
</script>

<template>
  <article class="card rise flex flex-col p-5" :style="{ '--i': index ?? 0 }">
    <p class="eyebrow">
      {{ categoryLabel[insight.category] ?? insight.category }}<template v-if="brand"> · {{ brand }}</template> · {{ kindLabel[insight.kind] }}
    </p>
    <h3 class="mt-2 text-lg font-medium leading-snug text-ink">{{ insight.title }}</h3>

    <AnimatePresence :initial="false">
      <motion.div
        v-if="expanded"
        key="more"
        class="overflow-hidden"
        :initial="{ height: 0, opacity: 0 }"
        :animate="{ height: 'auto', opacity: 1 }"
        :exit="{ height: 0, opacity: 0 }"
        :transition="{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }"
      >
        <div class="space-y-3 pt-3 text-mist">
          <p>{{ insight.explanation }}</p>
          <div v-if="insight.whyItMatters">
            <p class="text-sm font-medium text-ink">Why this matters</p>
            <p class="mt-1">{{ insight.whyItMatters }}</p>
          </div>
          <p v-if="insight.limitations" class="text-sm text-fog">Limitation: {{ insight.limitations }}</p>
        </div>
      </motion.div>
    </AnimatePresence>

    <div class="mt-auto pt-4">
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
        <LevelTag label="Confidence" :level="insight.confidence" />
        <span class="inline-flex items-center gap-2 text-sm text-mist">
          Evidence
          <EvidenceChips :refs="insight.evidenceRefs" :run-id="runId" :title="insight.title" />
        </span>
      </div>
      <div class="mt-3 flex flex-wrap gap-1">
        <button type="button" class="btn-quiet -ml-3" :aria-expanded="expanded" @click="expanded = !expanded">
          {{ expanded ? 'Hide explanation' : 'Why we think this' }}
        </button>
        <button type="button" class="btn-quiet" @click="evidence.show(runId, props.insight.evidenceRefs, props.insight.title)">View evidence</button>
      </div>
    </div>
  </article>
</template>
