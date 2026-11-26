<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <div class="mx-auto max-w-xl pt-10">
    <h1 class="font-display text-3xl text-ink">This page doesn't exist</h1>
    <p class="mt-2 text-mist">The link may be old, or the research was deleted.</p>
    <div class="mt-6 flex flex-wrap gap-2">
      <RouterLink to="/" class="btn-primary">Research a company</RouterLink>
      <RouterLink to="/research" class="btn-secondary">See your research</RouterLink>
    </div>
  </div>
</template>
