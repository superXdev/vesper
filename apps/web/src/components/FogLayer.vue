<script setup lang="ts">
// Page atmosphere: two slow fog banks behind everything. Background only, never over content.
</script>

<template>
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
    <div class="fog fog-a" />
    <div class="fog fog-b" />
  </div>
</template>

<style scoped>
.fog {
  position: absolute;
  width: 70vw;
  height: 60vh;
  border-radius: 50%;
  filter: blur(60px);
  opacity: 0.5;
}
.fog-a {
  top: -20vh;
  left: -15vw;
  background: radial-gradient(closest-side, rgb(58 47 92 / 0.9), transparent);
  animation: fog-drift-a 38s ease-in-out infinite alternate;
}
.fog-b {
  bottom: -25vh;
  right: -20vw;
  background: radial-gradient(closest-side, rgb(36 28 61 / 1), transparent);
  animation: fog-drift-b 46s ease-in-out infinite alternate;
}
</style>
