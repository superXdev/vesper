<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import EvidenceDrawer from '@/components/EvidenceDrawer.vue'
import logoUrl from '@/assets/vesper-logo.svg'

const route = useRoute()
const menuOpen = ref(false)
watch(() => route.fullPath, () => (menuOpen.value = false))

const nav = [
  { to: '/', label: 'New research', exact: true },
  { to: '/research', label: 'Research' },
  { to: '/experiments', label: 'Experiments' },
  { to: '/monitor', label: 'Monitor' },
  { to: '/reports', label: 'Reports' },
  { to: '/settings', label: 'Settings' },
]
const active = (item: (typeof nav)[number]) => (item.exact ? route.path === item.to : route.path.startsWith(item.to))
</script>

<template>
  <a href="#main" class="sr-only z-50 rounded-control bg-violet px-3 py-2 text-night focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
  <header class="border-b border-line">
    <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
      <RouterLink to="/" class="flex min-h-11 items-center">
        <img :src="logoUrl" alt="Vesper" width="100" height="32" class="h-8 w-auto">
      </RouterLink>
      <nav aria-label="Main" class="hidden md:block">
        <ul class="flex gap-1">
          <li v-for="item in nav" :key="item.to">
            <RouterLink
              :to="item.to"
              class="flex min-h-11 items-center rounded-control px-3 text-sm transition-colors duration-150"
              :class="active(item) ? 'text-violet' : 'text-mist hover:bg-twilight hover:text-ink'"
              :aria-current="active(item) ? 'page' : undefined"
            >
              {{ item.label }}
            </RouterLink>
          </li>
        </ul>
      </nav>
      <button type="button" class="btn-quiet md:hidden" :aria-expanded="menuOpen" aria-controls="mobile-nav" @click="menuOpen = !menuOpen">Menu</button>
    </div>
    <nav v-if="menuOpen" id="mobile-nav" aria-label="Main" class="border-t border-line md:hidden">
      <ul class="mx-auto max-w-6xl px-4 py-2">
        <li v-for="item in nav" :key="item.to">
          <RouterLink :to="item.to" class="flex min-h-11 items-center rounded-control px-3" :class="active(item) ? 'text-violet' : 'text-mist'" :aria-current="active(item) ? 'page' : undefined">
            {{ item.label }}
          </RouterLink>
        </li>
      </ul>
    </nav>
  </header>

  <main id="main" class="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
    <RouterView />
  </main>

  <EvidenceDrawer />
</template>
