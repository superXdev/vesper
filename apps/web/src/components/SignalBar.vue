<script setup lang="ts">
// A 3-step signal meter with a word label. Not a score: unknown shows as "Not checked", never as empty.
// Segments fill once on arrival, left to right, so strength reads before the label.
import type { Signal } from '@vesper/core/types'
import { signalLabel } from '@/format'

defineProps<{ signal: Signal; strength: number }>()
</script>

<template>
  <span class="inline-flex items-center gap-2">
    <span class="flex gap-0.5" aria-hidden="true">
      <span
        v-for="i in 3"
        :key="i"
        class="relative h-2 w-5 overflow-hidden rounded-[2px]"
        :class="signal === 'unknown' ? 'border border-dashed border-edge' : 'bg-twilight'"
      >
        <span
          v-if="signal !== 'unknown' && i <= strength"
          class="segment absolute inset-0 origin-left bg-violet"
          :style="{ animationDelay: `${120 + i * 90}ms` }"
        />
      </span>
    </span>
    <span class="text-sm" :class="signal === 'unknown' ? 'text-fog' : 'text-mist'">{{ signalLabel[signal] }}</span>
  </span>
</template>

<style scoped>
.segment {
  animation: fill 420ms var(--ease-out) both;
}
@keyframes fill {
  from {
    transform: scaleX(0);
  }
}
</style>
