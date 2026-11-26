<script setup lang="ts">
// Company switcher for per-company views. The choice lives in ?company= so the view is linkable.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { CompanyProfile } from '@vesper/core/types'

const props = defineProps<{ companies: CompanyProfile[] }>()
const route = useRoute()
const router = useRouter()
const selected = computed(() => props.companies.find(c => c.domain === route.query.company) ?? props.companies[0])
defineExpose({ selected })
const pick = (domain: string) => router.replace({ query: { ...route.query, company: domain } })
</script>

<template>
  <div v-if="companies.length > 1" class="flex flex-wrap gap-2" role="group" aria-label="Company">
    <button
      v-for="c in companies"
      :key="c.domain"
      type="button"
      class="min-h-11 rounded-control border px-3 text-sm transition-colors duration-150"
      :class="selected?.domain === c.domain ? 'border-violet bg-twilight text-ink' : 'border-line text-mist hover:text-ink'"
      :aria-pressed="selected?.domain === c.domain"
      @click="pick(c.domain)"
    >
      {{ c.brand }}<span v-if="c.role === 'target'" class="text-fog"> (target)</span>
    </button>
  </div>
</template>
