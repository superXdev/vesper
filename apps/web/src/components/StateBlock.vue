<script setup lang="ts">
// Empty, loading and error states: each names the cause and the next action (R-27).
// The ghost sets the tone: searching while loading, low eyes on error, curious when empty.
import VesperGhost from './VesperGhost.vue'

defineProps<{ kind: 'empty' | 'loading' | 'error'; title: string; detail?: string }>()
</script>

<template>
  <div
    class="card rise flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8"
    :role="kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined"
  >
    <VesperGhost :size="72" :mood="kind === 'loading' ? 'searching' : kind === 'error' ? 'error' : 'idle'" class="shrink-0" />
    <div class="flex flex-col items-start gap-3">
      <h2 class="font-display text-xl" :class="kind === 'error' ? 'text-blood' : 'text-ink'">{{ title }}</h2>
      <p v-if="detail" class="max-w-prose text-mist">{{ detail }}</p>
      <slot />
    </div>
  </div>
</template>
