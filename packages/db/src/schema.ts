// Snapshot-oriented data model (spec §34):
// Workspace → Project → Research → Run → Snapshot (one per company) → SourceRun / Evidence / Unknown.
// Analysis output (insights, opportunities) belongs to a Run; experiments outlive runs.
import { AREA_STATUSES, EXPERIMENT_STATUSES, RUN_STATUSES, SCOPES, type Analysis, type ChannelScore, type CompanyIdentity, type ContentItem, type Discovered, type ExperimentPlan, type ExperimentTask } from "@vesper/core/types";
import { relations, sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const researchScope = pgEnum("research_scope", SCOPES);
export const runStatus = pgEnum("run_status", RUN_STATUSES);
export const companyRole = pgEnum("company_role", ["target", "competitor"]);
export const sourceStatus = pgEnum("source_status", AREA_STATUSES);
export const evidenceKind = pgEnum("evidence_kind", ["observation", "derivation"]);
export const statementKind = pgEnum("statement_kind", ["observed", "inferred", "hypothesis", "recommendation"]);
export const level = pgEnum("level", ["high", "medium", "low"]);
export const experimentStatus = pgEnum("experiment_status", EXPERIMENT_STATUSES);

export const workspaces = pgTable("workspaces", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const projects = pgTable("projects", {
  id: id(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

/** Saved companies, deduplicated by domain within a workspace. */
export const companies = pgTable(
  "companies",
  {
    id: id(),
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    logoUrl: text("logo_url"),
    watched: boolean("watched").notNull().default(false),
    createdAt: createdAt(),
  },
  t => [uniqueIndex("companies_workspace_domain").on(t.workspaceId, t.domain)],
);

export const research = pgTable(
  "research",
  {
    id: id(),
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    targetCompanyId: uuid("target_company_id").notNull().references(() => companies.id),
    scope: researchScope("scope").notNull().default("full"),
    createdAt: createdAt(),
  },
  t => [index("research_workspace").on(t.workspaceId, t.createdAt)],
);

export const researchCompanies = pgTable(
  "research_companies",
  {
    researchId: uuid("research_id").notNull().references(() => research.id, { onDelete: "cascade" }),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    role: companyRole("role").notNull(),
    position: integer("position").notNull(),
  },
  t => [uniqueIndex("research_companies_pk").on(t.researchId, t.companyId)],
);

/** One execution of a research (first run or manual refresh). */
export const runs = pgTable(
  "runs",
  {
    id: id(),
    researchId: uuid("research_id").notNull().references(() => research.id, { onDelete: "cascade" }),
    status: runStatus("status").notNull().default("queued"),
    aiProvider: text("ai_provider").notNull().default("none"),
    aiModel: text("ai_model"),
    /** Deterministic + AI analysis: overview, strategy, comparison, limitations. */
    analysis: jsonb("analysis").$type<Analysis>(),
    error: text("error"),
    createdAt: createdAt(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  t => [
    index("runs_research").on(t.researchId, t.createdAt),
    // At most one active run per research, enforced by the database (no double refresh race).
    uniqueIndex("runs_one_active").on(t.researchId).where(sql`${t.status} in ('queued', 'running', 'analyzing')`),
  ],
);

/** What one company looked like during one run. Diffs compare snapshots of the same company. */
export const snapshots = pgTable(
  "snapshots",
  {
    id: id(),
    runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    role: companyRole("role").notNull(),
    /** Evidence id prefix for this company within the run ("A" target, "B"… competitors). */
    prefix: text("prefix").notNull(),
    status: sourceStatus("status").notNull().default("pending"),
    brand: text("brand"),
    discovered: jsonb("discovered").$type<Discovered>(),
    identity: jsonb("identity").$type<CompanyIdentity>(),
    scorecard: jsonb("scorecard").$type<ChannelScore[]>(),
    content: jsonb("content").$type<ContentItem[]>(),
    credits: integer("credits"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  t => [index("snapshots_company").on(t.companyId, t.createdAt), uniqueIndex("snapshots_run_company").on(t.runId, t.companyId)],
);

/** Each source area persists independently so a run can resume and show partial results. */
export const sourceRuns = pgTable(
  "source_runs",
  {
    id: id(),
    snapshotId: uuid("snapshot_id").notNull().references(() => snapshots.id, { onDelete: "cascade" }),
    area: text("area").notNull(),
    status: sourceStatus("status").notNull().default("pending"),
    reason: text("reason"),
    ms: integer("ms"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [uniqueIndex("source_runs_snapshot_area").on(t.snapshotId, t.area)],
);

export const evidence = pgTable(
  "evidence",
  {
    id: id(),
    snapshotId: uuid("snapshot_id").notNull().references(() => snapshots.id, { onDelete: "cascade" }),
    /** Citation key, unique within a run, e.g. "A12". */
    ref: text("ref").notNull(),
    area: text("area").notNull(),
    source: text("source").notNull(),
    kind: evidenceKind("kind").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    method: text("method").notNull(),
    reliability: level("reliability").notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    data: jsonb("data"),
  },
  t => [uniqueIndex("evidence_snapshot_ref").on(t.snapshotId, t.ref), index("evidence_snapshot_area").on(t.snapshotId, t.area)],
);

/** Things we could not check. Unknown is never "none" (spec §35). */
export const unknowns = pgTable("unknowns", {
  id: id(),
  snapshotId: uuid("snapshot_id").notNull().references(() => snapshots.id, { onDelete: "cascade" }),
  area: text("area").notNull(),
  channel: text("channel").notNull(),
  reason: text("reason").notNull(),
  manualCheck: text("manual_check"),
});

export const insights = pgTable(
  "insights",
  {
    id: id(),
    runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    kind: statementKind("kind").notNull(),
    title: text("title").notNull(),
    explanation: text("explanation").notNull(),
    whyItMatters: text("why_it_matters"),
    confidence: level("confidence").notNull(),
    evidenceRefs: text("evidence_refs").array().notNull().default(sql`'{}'::text[]`),
    limitations: text("limitations"),
    rank: integer("rank").notNull().default(0),
    generatedBy: text("generated_by").notNull(),
  },
  t => [index("insights_run").on(t.runId)],
);

export const opportunities = pgTable(
  "opportunities",
  {
    id: id(),
    runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    whyItExists: text("why_it_exists").notNull(),
    marketPattern: text("market_pattern").notNull(),
    potential: level("potential").notNull(),
    confidence: level("confidence").notNull(),
    effort: level("effort").notNull(),
    suggestedExperiment: jsonb("suggested_experiment").$type<ExperimentPlan>().notNull(),
    assumptions: jsonb("assumptions").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    evidenceRefs: text("evidence_refs").array().notNull().default(sql`'{}'::text[]`),
    rank: integer("rank").notNull().default(0),
    generatedBy: text("generated_by").notNull(),
  },
  t => [index("opportunities_run").on(t.runId)],
);

export const experiments = pgTable(
  "experiments",
  {
    id: id(),
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    researchId: uuid("research_id").references(() => research.id, { onDelete: "set null" }),
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    goal: text("goal").notNull(),
    hypothesis: text("hypothesis").notNull(),
    tasks: jsonb("tasks").$type<ExperimentTask[]>().notNull().default(sql`'[]'::jsonb`),
    metrics: jsonb("metrics").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    durationDays: integer("duration_days"),
    evidenceRefs: text("evidence_refs").array().notNull().default(sql`'{}'::text[]`),
    status: experimentStatus("status").notNull().default("planned"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [index("experiments_workspace").on(t.workspaceId, t.createdAt)],
);

export const researchRelations = relations(research, ({ one, many }) => ({
  target: one(companies, { fields: [research.targetCompanyId], references: [companies.id] }),
  companies: many(researchCompanies),
  runs: many(runs),
}));
export const researchCompaniesRelations = relations(researchCompanies, ({ one }) => ({
  research: one(research, { fields: [researchCompanies.researchId], references: [research.id] }),
  company: one(companies, { fields: [researchCompanies.companyId], references: [companies.id] }),
}));
export const runsRelations = relations(runs, ({ one, many }) => ({
  research: one(research, { fields: [runs.researchId], references: [research.id] }),
  snapshots: many(snapshots),
  insights: many(insights),
  opportunities: many(opportunities),
}));
export const snapshotsRelations = relations(snapshots, ({ one, many }) => ({
  run: one(runs, { fields: [snapshots.runId], references: [runs.id] }),
  company: one(companies, { fields: [snapshots.companyId], references: [companies.id] }),
  sourceRuns: many(sourceRuns),
  evidence: many(evidence),
  unknowns: many(unknowns),
}));
export const sourceRunsRelations = relations(sourceRuns, ({ one }) => ({ snapshot: one(snapshots, { fields: [sourceRuns.snapshotId], references: [snapshots.id] }) }));
export const evidenceRelations = relations(evidence, ({ one }) => ({ snapshot: one(snapshots, { fields: [evidence.snapshotId], references: [snapshots.id] }) }));
export const unknownsRelations = relations(unknowns, ({ one }) => ({ snapshot: one(snapshots, { fields: [unknowns.snapshotId], references: [snapshots.id] }) }));
export const insightsRelations = relations(insights, ({ one }) => ({ run: one(runs, { fields: [insights.runId], references: [runs.id] }) }));
export const opportunitiesRelations = relations(opportunities, ({ one }) => ({ run: one(runs, { fields: [opportunities.runId], references: [runs.id] }) }));
export const experimentsRelations = relations(experiments, ({ one }) => ({
  research: one(research, { fields: [experiments.researchId], references: [research.id] }),
  opportunity: one(opportunities, { fields: [experiments.opportunityId], references: [opportunities.id] }),
}));
