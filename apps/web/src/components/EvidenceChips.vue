<script setup lang="ts">
// The identity motif (DESIGN.md): every claim carries mono citation chips that open its evidence.
import { useEvidenceStore } from '@/stores/evidence'

const props = defineProps<{ refs: string[]; runId: string; title: string; max?: number }>()
const evidence = useEvidenceStore()
const shown = () => props.refs.slice(0, props.max ?? 4)
</script>

<template>
  <span v-if="refs.length" class="inline-flex flex-wrap items-center gap-1 align-middle">
    <button
      v-for="r in shown()"
      :key="r"
      type="button"
      class="min-h-7 rounded-control border border-line bg-twilight px-1.5 font-mono text-xs text-mist transition-colors duration-150 hover:border-violet hover:text-ink"
      :aria-label="`Evidence ${r}`"
      @click="evidence.show(runId, [r], title)"
    >
      {{ r }}
    </button>
    <button
      v-if="refs.length > shown().length"
      type="button"
      class="min-h-7 rounded-control px-1.5 text-xs text-fog hover:text-ink"
      @click="evidence.show(runId, refs, title)"
    >
      +{{ refs.length - shown().length }}
    </button>
  </span>
</template>
