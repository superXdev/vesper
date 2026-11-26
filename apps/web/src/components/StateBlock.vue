<script setup lang="ts">
// Empty, loading and error states: each names the cause and the next action (R-27).
defineProps<{ kind: 'empty' | 'loading' | 'error'; title: string; detail?: string }>()
</script>

<template>
  <div
    class="card flex flex-col items-start gap-3 p-6"
    :role="kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined"
  >
    <h2 class="font-medium" :class="kind === 'error' ? 'text-blood' : 'text-ink'">{{ title }}</h2>
    <p v-if="detail" class="max-w-prose text-sm text-mist">{{ detail }}</p>
    <slot />
  </div>
</template>
