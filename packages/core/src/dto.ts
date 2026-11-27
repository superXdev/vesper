// API response shapes shared by the API, web app, CLI and MCP server.
// Type-only: safe to import from browser code.
import type { Analysis, Level } from "./analyze/types.js";
import type { ContentItem } from "./collect/evidence.js";

export type { ContentItem };

// The value lists below are the single source for these unions: the database enums and API validation use them too.
export const RUN_STATUSES = ["queued", "running", "analyzing", "completed", "partial", "failed", "cancelled"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const SCOPES = ["full", "strategy", "channels", "seo_content", "ads_creative", "pricing_positioning"] as const;
export type Scope = (typeof SCOPES)[number];
export const AREA_STATUSES = ["pending", "running", "ok", "skipped", "error"] as const;
export type AreaStatus = (typeof AREA_STATUSES)[number];
export const EXPERIMENT_STATUSES = ["planned", "running", "done", "dropped"] as const;

/** A run in one of these states will not change again. */
export const TERMINAL: RunStatus[] = ["completed", "partial", "failed", "cancelled"];
/** Still queued or in progress. */
export const ACTIVE: RunStatus[] = ["queued", "running", "analyzing"];
/** Finished with a usable analysis. */
export const FINISHED_OK: RunStatus[] = ["completed", "partial"];

export interface ProviderInfo {
  id: "none" | "anthropic" | "openai" | "openai-compatible" | "claude-code" | "codex";
  label: string;
  available: boolean;
  detail: string;
}

/** A suggested competitor, offered before research starts so the user can pick who to compare. */
export interface CompetitorSuggestion {
  domain: string;
  name: string;
  /** One sentence on why they compete. */
  reason: string;
}

export interface CompetitorSuggestions {
  target: { domain: string; name: string; description?: string };
  /** Ranked, most direct competitor first. Empty when no suggestion source is available. */
  suggestions: CompetitorSuggestion[];
  /** "provider:model" that produced the list, if any. */
  generatedBy?: string;
  /** Why the list is empty or shorter than expected. */
  note?: string;
}

export interface CompanyRef {
  id: string;
  domain: string;
  name: string;
  description?: string | null;
  logoUrl?: string | null;
  /** The site's own icon from its most recent research that read the website. Set on research list targets. */
  faviconUrl?: string | null;
  watched: boolean;
}

export interface RunSummary {
  id: string;
  researchId: string;
  status: RunStatus;
  aiProvider: string;
  generatedBy?: string;
  createdAt: string;
  finishedAt?: string | null;
}

export interface ResearchSummary {
  id: string;
  scope: Scope;
  createdAt: string;
  target: CompanyRef;
  competitors: CompanyRef[];
  latestRun: RunSummary | null;
  runCount: number;
}

export interface ResearchDetail extends ResearchSummary {
  runs: RunSummary[];
}

export interface AreaProgress {
  area: string;
  label: string;
  status: AreaStatus;
  reason?: string | null;
  evidenceCount: number;
}

export interface CompanyProgress {
  companyId: string;
  domain: string;
  brand: string;
  role: "target" | "competitor";
  prefix: string;
  status: AreaStatus;
  logoUrl?: string | null;
  /** The site's own icon (apple-touch-icon or link rel=icon), once the website area has run. */
  faviconUrl?: string | null;
  areas: AreaProgress[];
}

export interface RunDetail extends RunSummary {
  error?: string | null;
  startedAt?: string | null;
  progress: CompanyProgress[];
  analysis: Analysis | null;
  sourcesChecked: number;
}

export interface EvidenceItem {
  ref: string;
  domain: string;
  brand: string;
  area: string;
  source: string;
  kind: "observation" | "derivation";
  title: string;
  url?: string | null;
  method: string;
  reliability: Level;
  observedAt: string;
  /** Days since capture. */
  ageDays: number;
  data: unknown;
}

/** One company's organic social posts and videos from a run, most viewed first. */
export interface CompanyContent {
  domain: string;
  brand: string;
  role: "target" | "competitor";
  /** Items without a view count (LinkedIn, Instagram images) come last, by likes. */
  items: ContentItem[];
}

export interface ExperimentTask {
  text: string;
  done: boolean;
}

export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

export interface ExperimentDto {
  id: string;
  researchId?: string | null;
  opportunityId?: string | null;
  /** Run the evidence refs belong to (the opportunity's run). */
  runId?: string | null;
  title: string;
  goal: string;
  hypothesis: string;
  tasks: ExperimentTask[];
  metrics: string[];
  durationDays?: number | null;
  evidenceRefs: string[];
  status: ExperimentStatus;
  createdAt: string;
  updatedAt: string;
  /** Target company of the research this came from. */
  company?: { domain: string; name: string } | null;
}

export interface MonitorEntry {
  company: CompanyRef;
  researchId: string | null;
  lastCheckedAt: string | null;
  runStatus: RunStatus | null;
  changes: Analysis["changes"];
  hasPrevious: boolean;
}

export interface Usage {
  month: string;
  runs: number;
  companiesResearched: number;
  scrapeCreatorsCredits: number;
  savedCompanies: number;
  experiments: number;
}

export type RunEvent =
  | { type: "area"; companyId: string; domain: string; area: string; label: string; status: AreaStatus; reason?: string | null; evidenceCount: number }
  | { type: "status"; status: RunStatus; message?: string }
  | { type: "message"; message: string }
  | { type: "done"; status: RunStatus };
