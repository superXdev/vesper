CREATE TYPE "public"."company_role" AS ENUM('target', 'competitor');--> statement-breakpoint
CREATE TYPE "public"."evidence_kind" AS ENUM('observation', 'derivation');--> statement-breakpoint
CREATE TYPE "public"."experiment_status" AS ENUM('planned', 'running', 'done', 'dropped');--> statement-breakpoint
CREATE TYPE "public"."level" AS ENUM('high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."research_scope" AS ENUM('full', 'strategy', 'channels', 'seo_content', 'ads_creative', 'pricing_positioning');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('queued', 'running', 'analyzing', 'completed', 'partial', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."source_status" AS ENUM('pending', 'running', 'ok', 'skipped', 'error');--> statement-breakpoint
CREATE TYPE "public"."statement_kind" AS ENUM('observed', 'inferred', 'hypothesis', 'recommendation');--> statement-breakpoint
CREATE TABLE "companies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"logo_url" text,
	"watched" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"ref" text NOT NULL,
	"area" text NOT NULL,
	"source" text NOT NULL,
	"kind" "evidence_kind" NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"method" text NOT NULL,
	"reliability" "level" NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"data" jsonb
);
--> statement-breakpoint
CREATE TABLE "experiments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"research_id" uuid,
	"opportunity_id" uuid,
	"title" text NOT NULL,
	"goal" text NOT NULL,
	"hypothesis" text NOT NULL,
	"tasks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"metrics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duration_days" integer,
	"evidence_refs" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" "experiment_status" DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "insights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"company_id" uuid,
	"category" text NOT NULL,
	"kind" "statement_kind" NOT NULL,
	"title" text NOT NULL,
	"explanation" text NOT NULL,
	"why_it_matters" text,
	"confidence" "level" NOT NULL,
	"evidence_refs" text[] DEFAULT '{}'::text[] NOT NULL,
	"limitations" text,
	"rank" integer DEFAULT 0 NOT NULL,
	"generated_by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"title" text NOT NULL,
	"why_it_exists" text NOT NULL,
	"market_pattern" text NOT NULL,
	"potential" "level" NOT NULL,
	"confidence" "level" NOT NULL,
	"effort" "level" NOT NULL,
	"suggested_experiment" jsonb NOT NULL,
	"assumptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"evidence_refs" text[] DEFAULT '{}'::text[] NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"generated_by" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid,
	"target_company_id" uuid NOT NULL,
	"scope" "research_scope" DEFAULT 'full' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_companies" (
	"research_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"role" "company_role" NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"research_id" uuid NOT NULL,
	"status" "run_status" DEFAULT 'queued' NOT NULL,
	"ai_provider" text DEFAULT 'none' NOT NULL,
	"ai_model" text,
	"analysis" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"role" "company_role" NOT NULL,
	"prefix" text NOT NULL,
	"status" "source_status" DEFAULT 'pending' NOT NULL,
	"brand" text,
	"discovered" jsonb,
	"identity" jsonb,
	"scorecard" jsonb,
	"content" jsonb,
	"credits" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "source_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"area" text NOT NULL,
	"status" "source_status" DEFAULT 'pending' NOT NULL,
	"reason" text,
	"ms" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unknowns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"reason" text NOT NULL,
	"manual_check" text
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_snapshot_id_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experiments" ADD CONSTRAINT "experiments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experiments" ADD CONSTRAINT "experiments_research_id_research_id_fk" FOREIGN KEY ("research_id") REFERENCES "public"."research"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experiments" ADD CONSTRAINT "experiments_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insights" ADD CONSTRAINT "insights_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insights" ADD CONSTRAINT "insights_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research" ADD CONSTRAINT "research_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research" ADD CONSTRAINT "research_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research" ADD CONSTRAINT "research_target_company_id_companies_id_fk" FOREIGN KEY ("target_company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_companies" ADD CONSTRAINT "research_companies_research_id_research_id_fk" FOREIGN KEY ("research_id") REFERENCES "public"."research"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_companies" ADD CONSTRAINT "research_companies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_research_id_research_id_fk" FOREIGN KEY ("research_id") REFERENCES "public"."research"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_runs" ADD CONSTRAINT "source_runs_snapshot_id_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unknowns" ADD CONSTRAINT "unknowns_snapshot_id_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "companies_workspace_domain" ON "companies" USING btree ("workspace_id","domain");--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_snapshot_ref" ON "evidence" USING btree ("snapshot_id","ref");--> statement-breakpoint
CREATE INDEX "experiments_workspace" ON "experiments" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "insights_run" ON "insights" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "opportunities_run" ON "opportunities" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "research_workspace" ON "research" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "research_companies_pk" ON "research_companies" USING btree ("research_id","company_id");--> statement-breakpoint
CREATE INDEX "runs_research" ON "runs" USING btree ("research_id","created_at");--> statement-breakpoint
CREATE INDEX "snapshots_company" ON "snapshots" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "snapshots_run_company" ON "snapshots" USING btree ("run_id","company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "source_runs_snapshot_area" ON "source_runs" USING btree ("snapshot_id","area");