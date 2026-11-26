<script setup lang="ts">
// App shell. IA (spec §8): Research is the home of work; Experiments and Monitor follow from it.
// "New research" is the one pumpkin action in the header. Reports and Settings sit apart as utilities.
import { ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { AnimatePresence, MotionConfig, motion } from 'motion-v'
import EvidenceDrawer from '@/components/EvidenceDrawer.vue'
import FogLayer from '@/components/FogLayer.vue'
import VesperGhost from '@/components/VesperGhost.vue'

const route = useRoute()
const menuOpen = ref(false)
watch(() => route.fullPath, () => (menuOpen.value = false))

const primary = [
  { to: '/research', label: 'Research' },
  { to: '/experiments', label: 'Experiments' },
  { to: '/monitor', label: 'Monitor' },
]
const utility = [
  { to: '/reports', label: 'Reports' },
  { to: '/settings', label: 'Settings' },
]
const active = (to: string) => route.path.startsWith(to)
</script>

<template>
  <MotionConfig reduced-motion="user">
    <FogLayer />
    <a href="#main" class="sr-only z-50 rounded-control bg-violet px-3 py-2 text-night focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line/70 bg-night/85 backdrop-blur-md">
      <div class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-2.5 sm:px-6">
        <RouterLink to="/" class="group flex min-h-11 items-center gap-2" aria-label="Vesper home">
          <VesperGhost :size="34" class="transition-transform duration-200 group-hover:-translate-y-0.5" />
          <span class="font-display text-2xl text-ink">Vesper</span>
        </RouterLink>

        <nav aria-label="Main" class="hidden flex-1 md:block">
          <ul class="flex items-center gap-1">
            <li v-for="item in primary" :key="item.to" class="relative">
              <RouterLink
                :to="item.to"
                class="relative flex min-h-11 items-center rounded-control px-3 text-sm transition-colors duration-150"
                :class="active(item.to) ? 'text-ink' : 'text-mist hover:text-ink'"
                :aria-current="active(item.to) ? 'page' : undefined"
              >
                <motion.span
                  v-if="active(item.to)"
                  layout-id="nav-pill"
                  class="absolute inset-0 -z-10 rounded-control bg-twilight"
                  :transition="{ type: 'spring', stiffness: 420, damping: 34 }"
                />
                {{ item.label }}
              </RouterLink>
            </li>
            <li class="mx-2 h-5 w-px bg-line" aria-hidden="true" />
            <li v-for="item in utility" :key="item.to">
              <RouterLink
                :to="item.to"
                class="flex min-h-11 items-center px-2 text-sm transition-colors duration-150"
                :class="active(item.to) ? 'text-violet' : 'text-fog hover:text-ink'"
                :aria-current="active(item.to) ? 'page' : undefined"
              >
                {{ item.label }}
              </RouterLink>
            </li>
          </ul>
        </nav>

        <RouterLink v-if="route.name !== 'home'" to="/" class="btn-primary ml-auto hidden md:inline-flex">New research</RouterLink>

        <button
          type="button"
          class="btn-quiet ml-auto md:hidden"
          :aria-expanded="menuOpen"
          aria-controls="mobile-nav"
          @click="menuOpen = !menuOpen"
        >
          {{ menuOpen ? 'Close' : 'Menu' }}
        </button>
      </div>

      <AnimatePresence>
        <motion.nav
          v-if="menuOpen"
          id="mobile-nav"
          key="mobile-nav"
          aria-label="Main"
          class="overflow-hidden border-t border-line md:hidden"
          :initial="{ height: 0, opacity: 0 }"
          :animate="{ height: 'auto', opacity: 1 }"
          :exit="{ height: 0, opacity: 0 }"
          :transition="{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }"
        >
          <ul class="mx-auto max-w-6xl px-4 py-3">
            <li>
              <RouterLink to="/" class="btn-primary mb-2 w-full">New research</RouterLink>
            </li>
            <li v-for="item in [...primary, ...utility]" :key="item.to">
              <RouterLink
                :to="item.to"
                class="flex min-h-11 items-center rounded-control px-3"
                :class="active(item.to) ? 'bg-twilight text-ink' : 'text-mist'"
                :aria-current="active(item.to) ? 'page' : undefined"
              >
                {{ item.label }}
              </RouterLink>
            </li>
          </ul>
        </motion.nav>
      </AnimatePresence>
    </header>

    <main id="main" class="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <RouterView v-slot="{ Component, route: r }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="(r.matched[0]?.path ?? r.path)" />
        </Transition>
      </RouterView>
    </main>

    <EvidenceDrawer />
  </MotionConfig>
</template>
