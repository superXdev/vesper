<script setup lang="ts">
// Settings are read-only in the MVP: they come from the server's .env file.
import { onMounted, ref } from 'vue'
import type { Usage } from '@vesper/core/types'
import { api, type ProvidersResponse } from '@/api'
import StateBlock from '@/components/StateBlock.vue'

const providers = ref<ProvidersResponse | null>(null)
const usage = ref<Usage | null>(null)
const error = ref<string | null>(null)

async function load() {
  error.value = null
  try {
    ;[providers.value, usage.value] = await Promise.all([api.providers(), api.usage()])
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}
onMounted(load)
</script>

<template>
  <div>
  <h1 class="rise font-display text-4xl text-ink">Settings</h1>
  <p class="rise mt-2 max-w-prose text-mist" style="--i: 1">These settings come from the <code class="font-mono text-sm text-ink">.env</code> file at the repo root. Edit it and restart <code class="font-mono text-sm text-ink">pnpm dev</code> to change them.</p>

  <div class="mt-8 space-y-10">
    <StateBlock v-if="error" kind="error" title="Couldn't load settings" :detail="error"><button type="button" class="btn-secondary" @click="load">Try again</button></StateBlock>
    <StateBlock v-else-if="!providers || !usage" kind="loading" title="Loading settings…" />
    <template v-else>
      <section aria-labelledby="usage">
        <h2 id="usage" class="section-title">Usage in {{ usage.month }}</h2>
        <dl class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div class="card p-4"><dt class="text-sm text-fog">Research runs</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ usage.runs }}</dd></div>
          <div class="card p-4"><dt class="text-sm text-fog">Company snapshots</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ usage.companiesResearched }}</dd></div>
          <div class="card p-4"><dt class="text-sm text-fog">Scrape Creators credits</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ usage.scrapeCreatorsCredits }}</dd></div>
          <div class="card p-4"><dt class="text-sm text-fog">Saved companies</dt><dd class="mt-1 font-display text-3xl text-ink tabular-nums">{{ usage.savedCompanies }}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="engines">
        <h2 id="engines" class="section-title">Analysis engines</h2>
        <p class="mt-1 text-sm text-fog">Default: <span class="text-ink">{{ providers.providers.find(p => p.id === providers!.default)?.label ?? providers.default }}</span> (set with <code class="font-mono">AI_PROVIDER</code>)</p>
        <ul class="mt-4 divide-y divide-line rounded-card border border-line bg-dusk">
          <li v-for="p in providers.providers" :key="p.id" class="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
            <span class="text-ink">{{ p.label }}</span>
            <span class="text-sm" :class="p.available ? 'text-moss' : 'text-fog'">{{ p.available ? 'Ready' : 'Not set up' }} · {{ p.detail }}</span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="sources">
        <h2 id="sources" class="section-title">Data sources</h2>
        <div class="card mt-4 p-4">
          <p class="text-ink">Scrape Creators <span class="text-sm" :class="providers.scrapeCreators ? 'text-moss' : 'text-fog'">{{ providers.scrapeCreators ? 'Ready' : 'Not set up' }}</span></p>
          <p class="mt-1 text-sm text-mist">Unlocks ad libraries, social stats, founders and Reddit. Without it these areas show as "Not checked". Set <code class="font-mono">SCRAPECREATORS_API_KEY</code>.</p>
        </div>
      </section>
    </template>
  </div>
  </div>
</template>
