<script setup lang="ts">
import type { Level } from '@vesper/core/types'
import { levelLabel } from '@/format'

defineProps<{ label: string; level: Level }>()
</script>

<template>
  <span class="text-sm text-mist">
    {{ label }}
    <span class="font-medium" :class="level === 'high' ? 'text-moss' : level === 'medium' ? 'text-wax' : 'text-mist'">{{ levelLabel(level) }}</span>
  </span>
</template>
