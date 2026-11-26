import type { ChannelScore } from "./scorecard.js";

export type Level = "high" | "medium" | "low";
/** Facts vs inferences (spec §14). */
export type StatementKind = "observed" | "inferred" | "hypothesis" | "recommendation";
export type Category = "seo" | "content" | "product" | "paid" | "social" | "community" | "partnerships" | "sales";
export type Signal = "strong" | "moderate" | "weak" | "none" | "unknown";
/** Missing information is never negative evidence (spec §35). */
export type Coverage = "observed" | "no_result" | "not_checked";

// ---- Inputs (what the worker loads from the database) ----------------------

export interface EvidenceInput {
  id: string;
  source: string;
  area: string;
  kind: "observation" | "derivation";
  title: string;
  url?: string | null;
  observedAt: string;
  data: unknown;
  reliability: Level;
  method: string;
}

export interface UnknownInput {
  channel: string;
  reason: string;
  manualCheck?: string | null;
  area?: string;
}

export interface AreaInput {
  area: string;
  state: string;
  reason?: string | null;
}

export interface CompanyInput {
  domain: string;
  brand: string;
  role: "target" | "competitor";
  evidence: EvidenceInput[];
  unknowns: UnknownInput[];
  scorecard: ChannelScore[];
  areas: AreaInput[];
  /** Latest earlier snapshot of the same company, for change detection. */
  previous?: { capturedAt: string; evidence: EvidenceInput[]; scorecard: ChannelScore[] };
}

// ---- Outputs -----------------------------------------------------------------

export interface CategorySignal {
  category: Category;
  label: string;
  signal: Signal;
  strength: 0 | 1 | 2 | 3;
  coverage: Coverage;
  summary: string;
  evidenceRefs: string[];
}

export interface PricingSummary {
  model: string;
  freePlan: boolean;
  freeTrial: boolean;
  trialDays?: number;
  perSeat: boolean;
  usageBased: boolean;
  salesAssisted: boolean;
  prices: string[];
  pricingPageFound: boolean;
  evidenceRefs: string[];
}

export interface SeoSummary {
  observed: boolean;
  totalUrls: number;
  comparisonPages: number;
  integrationPages: number;
  programmaticFamilies: { path: string; count: number; examples: string[] }[];
  contentUpdates90d: number;
  locales: string[];
  llmsTxt: boolean;
  evidenceRefs: string[];
}

export interface TimelineEvent {
  date: string;
  title: string;
  detail?: string;
  evidenceRefs: string[];
}

export interface Statement {
  text: string;
  evidenceRefs: string[];
}

export interface CompanyProfile {
  domain: string;
  brand: string;
  role: "target" | "competitor";
  whatTheyDo: Statement | null;
  headline?: string;
  tags: string[];
  categories: CategorySignal[];
  pricing: PricingSummary;
  seo: SeoSummary;
  strategy: { pillars: Statement[]; strongest?: Statement; weakness?: Statement };
  timeline: TimelineEvent[];
}

export interface Insight {
  /** Database id, set once persisted. */
  id?: string;
  key: string;
  domain?: string;
  category: Category | "positioning" | "pricing";
  kind: StatementKind;
  /** Level 1: the business answer. */
  title: string;
  /** Level 2: the explanation with observed numbers. */
  explanation: string;
  whyItMatters?: string;
  confidence: Level;
  /** Level 3: evidence ids (A1, B4…). */
  evidenceRefs: string[];
  limitations?: string;
  rank: number;
  generatedBy: string;
}

export interface ExperimentPlan {
  title: string;
  goal: string;
  hypothesis: string;
  tasks: string[];
  metrics: string[];
  durationDays: number;
}

export interface Opportunity {
  /** Database id, set once persisted (used to create experiments). */
  id?: string;
  key: string;
  title: string;
  whyItExists: string;
  marketPattern: string;
  potential: Level;
  confidence: Level;
  effort: Level;
  suggestedExperiment: ExperimentPlan;
  assumptions: string[];
  evidenceRefs: string[];
  rank: number;
  generatedBy: string;
}

export interface Finding {
  title: string;
  detail: string;
  evidenceRefs: string[];
}

export interface Comparison {
  companies: { domain: string; brand: string; role: "target" | "competitor" }[];
  matrix: { category: Category; label: string; cells: { domain: string; signal: Signal; strength: number }[] }[];
  shared: Finding[];
  differentiators: Finding[];
  gaps: Finding[];
  outliers: Finding[];
  pricing: { domain: string; brand: string; model: string }[];
  pricingPattern?: string;
}

export interface Change {
  domain: string;
  brand: string;
  title: string;
  whyItMatters: string;
  direction: "up" | "down" | "changed";
  material: boolean;
  before?: string;
  after?: string;
  evidenceRefs: string[];
}

export interface Limitation {
  domain: string;
  brand: string;
  area: string;
  reason: string;
  manualCheck?: string;
}

export interface Analysis {
  version: 1;
  generatedBy: string;
  aiError?: string;
  /** AI executive summary, when an AI provider ran. */
  summary?: string;
  companies: CompanyProfile[];
  comparison: Comparison;
  insights: Insight[];
  opportunities: Opportunity[];
  changes: Change[];
  hasPrevious: boolean;
  limitations: Limitation[];
  coverage: { areasTotal: number; areasCompleted: number; sourcesChecked: number };
}
