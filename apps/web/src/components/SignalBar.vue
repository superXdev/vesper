<script setup lang="ts">
// A 3-step signal meter with a word label. Not a score: unknown shows as "Not checked", never as empty.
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
        class="h-2 w-5 rounded-[2px]"
        :class="signal === 'unknown' ? 'border border-dashed border-edge' : i <= strength ? 'bg-violet' : 'bg-twilight'"
      />
    </span>
    <span class="text-sm" :class="signal === 'unknown' ? 'text-fog' : 'text-mist'">{{ signalLabel[signal] }}</span>
  </span>
</template>
