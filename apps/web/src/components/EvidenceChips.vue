<script setup lang="ts">
// The identity motif (DESIGN.md): every claim carries mono citation chips that open its evidence.
// Hover lifts the chip and lights its border pumpkin: "this opens the proof".
import { computed } from 'vue'
import { useEvidenceStore } from '@/stores/evidence'

const props = defineProps<{ refs: string[]; runId: string; title: string; max?: number }>()
const evidence = useEvidenceStore()
const shown = computed(() => props.refs.slice(0, props.max ?? 4))
</script>

<template>
  <span v-if="refs.length" class="inline-flex flex-wrap items-center gap-1 align-middle">
    <button
      v-for="r in shown"
      :key="r"
      type="button"
      class="min-h-7 rounded-control border border-line bg-twilight px-1.5 font-mono text-xs text-mist transition-[color,border-color,transform] duration-150 hover:-translate-y-px hover:border-pumpkin/70 hover:text-ink"
      :aria-label="`Evidence ${r}`"
      @click.stop="evidence.show(runId, [r], title)"
    >
      {{ r }}
    </button>
    <button
      v-if="refs.length > shown.length"
      type="button"
      class="min-h-7 rounded-control px-1.5 text-xs text-fog transition-colors duration-150 hover:text-ink"
      :aria-label="`All ${refs.length} evidence items`"
      @click.stop="evidence.show(runId, refs, title)"
    >
      +{{ refs.length - shown.length }}
    </button>
  </span>
</template>
