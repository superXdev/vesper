<script setup lang="ts">
import { RouterLink } from 'vue-router'
import VesperGhost from '@/components/VesperGhost.vue'
</script>

<template>
  <div class="mx-auto flex max-w-xl flex-col items-center pt-10 text-center">
    <div class="moonrise rise">
      <VesperGhost :size="128" mood="error" />
    </div>
    <h1 class="rise mt-8 font-display text-4xl text-ink" style="--i: 1">This page doesn't exist</h1>
    <p class="rise mt-3 text-mist" style="--i: 2">The link may be old, or the research was deleted.</p>
    <div class="rise mt-8 flex flex-wrap justify-center gap-2" style="--i: 3">
      <RouterLink to="/" class="btn-primary">Research a company</RouterLink>
      <RouterLink to="/research" class="btn-secondary">See your research</RouterLink>
    </div>
  </div>
</template>
