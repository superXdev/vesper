<script setup lang="ts">
// The logo ghost as a live character. Same geometry as brand/logo/masters/vesper-symbol.svg,
// with the eyes drawn as separate shapes so they can move.
// Moods: idle (eyes follow the pointer), searching (only while research runs),
// done (happy eyes), error (eyes low). Decorative: always aria-hidden.
import { computed, ref } from 'vue'
import { useMouse, usePreferredReducedMotion } from '@vueuse/core'

const props = withDefaults(defineProps<{ mood?: 'idle' | 'searching' | 'done' | 'error'; size?: number; track?: boolean }>(), {
  mood: 'idle',
  size: 64,
  track: true,
})

const el = ref<SVGSVGElement | null>(null)
const { x, y } = useMouse({ type: 'client', touch: false })
const reduced = usePreferredReducedMotion()

// Eye offset toward the pointer, capped at 7 units on the 256 grid.
const look = computed(() => {
  if (!props.track || props.mood !== 'idle' || reduced.value === 'reduce' || !el.value) return { x: 0, y: 0 }
  const r = el.value.getBoundingClientRect()
  const dx = x.value - (r.left + r.width / 2)
  const dy = y.value - (r.top + r.height * 0.48)
  const d = Math.hypot(dx, dy) || 1
  const pull = Math.min(1, d / 260)
  return { x: (dx / d) * 7 * pull, y: (dy / d) * 6 * pull }
})
const BODY =
  'M48 112 A80 80 0 0 1 208 112 V200 A26.67 26.67 0 0 1 154.67 200 A26.67 26.67 0 0 1 101.33 200 A26.67 26.67 0 0 1 48 200 Z'
</script>

<template>
  <svg
    ref="el"
    viewBox="0 0 256 256"
    :width="size"
    :height="size"
    class="ghost overflow-visible"
    :class="`ghost--${mood}`"
    aria-hidden="true"
    focusable="false"
  >
    <g class="ghost-body">
      <path :d="BODY" fill="var(--color-pumpkin)" />
      <g class="ghost-eyes" :style="{ transform: `translate(${look.x}px, ${look.y}px)` }">
        <template v-if="mood === 'done'">
          <path d="M84 130 Q100 108 116 130" fill="none" stroke="var(--color-night)" stroke-width="10" stroke-linecap="round" />
          <path d="M140 130 Q156 108 172 130" fill="none" stroke="var(--color-night)" stroke-width="10" stroke-linecap="round" />
        </template>
        <template v-else>
          <g class="ghost-eye">
            <ellipse cx="100" cy="124" rx="15" :ry="mood === 'error' ? 12 : 21" fill="var(--color-night)" />
            <circle v-if="mood !== 'error'" cx="106" cy="115" r="5.5" fill="var(--color-pumpkin)" />
          </g>
          <g class="ghost-eye">
            <ellipse cx="156" cy="124" rx="15" :ry="mood === 'error' ? 12 : 21" fill="var(--color-night)" />
            <circle v-if="mood !== 'error'" cx="162" cy="115" r="5.5" fill="var(--color-pumpkin)" />
          </g>
        </template>
        <ellipse cx="128" :cy="mood === 'error' ? 160 : 152" rx="7" :ry="mood === 'searching' ? 8 : 6" fill="var(--color-night)" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.ghost-eyes {
  transition: transform 180ms var(--ease-out);
}
/* Blink: scale the eyes flat for a moment, every few seconds, only when idle. */
.ghost--idle .ghost-eye {
  transform-box: fill-box;
  transform-origin: center;
  animation: blink 5.5s infinite;
}
.ghost--idle .ghost-eye:last-child {
  animation-delay: 30ms;
}
/* Searching: the ghost floats and its eyes scan, only while a run works. */
.ghost--searching .ghost-body {
  animation: float 2.4s ease-in-out infinite;
}
.ghost--searching .ghost-eyes {
  animation: scan 3.2s ease-in-out infinite;
}
.ghost--done .ghost-body {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: hop 520ms var(--ease-out) 1;
}
@keyframes blink {
  0%,
  94%,
  100% {
    transform: scaleY(1);
  }
  97% {
    transform: scaleY(0.1);
  }
}
@keyframes float {
  50% {
    transform: translateY(-10px);
  }
}
@keyframes scan {
  0%,
  100% {
    transform: translateX(-8px);
  }
  50% {
    transform: translateX(8px);
  }
}
@keyframes hop {
  40% {
    transform: translateY(-14px) scaleY(1.04);
  }
}
</style>
