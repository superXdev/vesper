<script setup lang="ts">
// Company switcher for per-company views. The choice lives in ?company= so the view is linkable.
// The highlight slides between companies so the switch reads as one control changing state.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { motion } from 'motion-v'
import type { CompanyProfile } from '@vesper/core/types'

const props = defineProps<{ companies: CompanyProfile[] }>()
const route = useRoute()
const router = useRouter()
const selected = computed(() => props.companies.find(c => c.domain === route.query.company) ?? props.companies[0])
defineExpose({ selected })
const pick = (domain: string) => router.replace({ query: { ...route.query, company: domain } })
</script>

<template>
  <div v-if="companies.length > 1" class="inline-flex max-w-full flex-wrap gap-1 rounded-card border border-line bg-dusk p-1" role="group" aria-label="Company">
    <button
      v-for="c in companies"
      :key="c.domain"
      type="button"
      class="relative min-h-11 rounded-control px-3 text-sm transition-colors duration-150"
      :class="selected?.domain === c.domain ? 'text-ink' : 'text-mist hover:text-ink'"
      :aria-pressed="selected?.domain === c.domain"
      @click="pick(c.domain)"
    >
      <motion.span
        v-if="selected?.domain === c.domain"
        layout-id="company-pill"
        class="absolute inset-0 rounded-control border border-edge bg-twilight"
        :transition="{ type: 'spring', stiffness: 420, damping: 34 }"
      />
      <span class="relative">{{ c.brand }}<span v-if="c.role === 'target'" class="text-fog"> (target)</span></span>
    </button>
  </div>
</template>
