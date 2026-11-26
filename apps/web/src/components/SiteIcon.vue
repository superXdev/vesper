<script setup lang="ts">
// A company's favicon: the icon its site declares, then Google's favicon service, then the ghost.
// Each failed image falls through to the next. Shown on a light tile because most favicons are drawn for light browser tabs.
import { computed, ref, watch } from 'vue'
import VesperGhost from './VesperGhost.vue'

const props = withDefaults(defineProps<{ domain: string; src?: string | null; size?: number }>(), { src: null, size: 56 })

const candidates = computed(() => [props.src, `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(props.domain)}`].filter((u): u is string => Boolean(u)))
const index = ref(0)
watch(() => candidates.value.join(' '), () => (index.value = 0))
const current = computed(() => candidates.value[index.value])
</script>

<template>
  <span v-if="current" class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-card border border-line bg-ink" :style="{ width: `${size}px`, height: `${size}px` }">
    <img :src="current" alt="" referrerpolicy="no-referrer" decoding="async" class="size-[70%] object-contain" @error="index++" />
  </span>
  <VesperGhost v-else :size="size" />
</template>
