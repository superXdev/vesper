// Human-readable labels. Users see words, not internal enums or scores (spec §10, §33).
import type { Coverage, Level, RunStatus, Signal, StatementKind } from '@vesper/core/types'

export const levelLabel = (l: Level): string => ({ high: 'High', medium: 'Medium', low: 'Low' })[l]

/** Facts vs inferences in plain words (spec §14). */
export const kindLabel: Record<StatementKind, string> = {
  observed: 'Observed',
  inferred: 'Interpretation',
  hypothesis: 'Hypothesis',
  recommendation: 'Recommendation',
}

export const signalLabel: Record<Signal, string> = {
  strong: 'Strong',
  moderate: 'Moderate',
  weak: 'Weak',
  none: 'No result',
  unknown: 'Not checked',
}

export const coverageLabel: Record<Coverage, string> = {
  observed: 'Observed',
  no_result: 'Checked, nothing meaningful found',
  not_checked: 'Not checked',
}

export const categoryLabel: Record<string, string> = {
  seo: 'SEO',
  content: 'Content',
  product: 'Product-led',
  paid: 'Paid ads',
  social: 'Social',
  community: 'Community',
  partnerships: 'Partnerships',
  sales: 'Sales',
  positioning: 'Positioning',
  pricing: 'Pricing',
}

export const runStatusLabel: Record<RunStatus, string> = {
  queued: 'Queued',
  running: 'Researching',
  analyzing: 'Analyzing',
  completed: 'Completed',
  partial: 'Completed with gaps',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

export const scopeLabel: Record<string, string> = {
  full: 'Full market analysis',
  strategy: 'Competitor strategy',
  channels: 'Marketing channels',
  seo_content: 'SEO & content',
  ads_creative: 'Ads & creative',
  pricing_positioning: 'Pricing & positioning',
}

const PROVIDER_LABEL: Record<string, string> = {
  anthropic: 'Anthropic API',
  openai: 'OpenAI API',
  'openai-compatible': 'OpenAI-compatible model',
  'claude-code': 'Claude Code',
  codex: 'Codex',
}

export function engineLabel(generatedBy: string): string {
  if (!generatedBy || generatedBy === 'rules') return 'Rule-based analysis'
  const [id, ...model] = generatedBy.split(':')
  const name = PROVIDER_LABEL[id ?? ''] ?? id
  return model.length ? `${name} (${model.join(':')})` : (name ?? generatedBy)
}

const dateFmt = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
const dateTimeFmt = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
const rel = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

export const formatDate = (iso?: string | null) => (iso ? dateFmt.format(new Date(iso)) : '')
export const formatDateTime = (iso?: string | null) => (iso ? dateTimeFmt.format(new Date(iso)) : '')

export function relativeTime(iso?: string | null): string {
  if (!iso) return ''
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return 'just now'
  if (abs < 3600) return rel.format(Math.round(diff / 60), 'minute')
  if (abs < 86_400) return rel.format(Math.round(diff / 3600), 'hour')
  return rel.format(Math.round(diff / 86_400), 'day')
}

/** Links built from scraped data must be http(s): never javascript: or data: URLs. */
export function safeUrl(u?: string | null): string | undefined {
  return u && /^https?:\/\//i.test(u) ? u : undefined
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
/** 1234567 → "1.2M". */
export const compact = (n: number) => compactFmt.format(n)
