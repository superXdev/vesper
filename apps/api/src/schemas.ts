// Request validation for every API input (the trust boundary).
import { zValidator as zv } from "@hono/zod-validator";
import { EXPERIMENT_STATUSES, PROVIDERS, REF_PATTERN, SCOPES } from "@vesper/core";
import { z } from "zod";
import { MAX_COMPETITORS } from "./research.js";

/** zValidator that answers 400 with one readable message instead of a raw ZodError. */
export const zValidator = <T extends z.ZodType, K extends "json" | "query" | "param">(target: K, schema: T) =>
  zv(target, schema, (result, c) => {
    if (!result.success) {
      const issue = result.error.issues[0];
      const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return c.json({ error: `${where}${issue?.message ?? "Invalid request"}` }, 400);
    }
  });

const domainInput = z.string().min(3).max(253);
const provider = z.enum(PROVIDERS as [string, ...string[]]);
const model = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/\[\]@-]{0,120}$/, "Invalid model name");
const ai = { aiProvider: provider.optional(), aiModel: model.optional() };

export const idParam = z.object({ id: z.uuid() });

export const createResearch = z.object({
  target: domainInput,
  competitors: z.array(domainInput).max(MAX_COMPETITORS).optional(),
  scope: z.enum(SCOPES).optional(),
  ...ai,
});
export const refresh = z.object(ai).optional();
export const suggestCompetitors = z.object({ target: domainInput, ...ai });

export const evidenceQuery = z.object({
  /** Comma-separated refs; anything that isn't a ref is ignored. */
  refs: z
    .string()
    .max(2000)
    .optional()
    .transform(v => v?.split(",").map(r => r.trim()).filter(r => REF_PATTERN.test(r))),
  area: z.string().max(40).optional(),
  domain: z.string().max(253).optional(),
});
export const exportQuery = z.object({ format: z.enum(["md", "json"]).default("md"), detail: z.enum(["brief", "detailed"]).default("brief"), run: z.uuid().optional() });

const title = z.string().min(1).max(300);
const text = z.string().max(2000);
const metrics = z.array(z.string().max(300)).max(20);
const task = z.object({ text: z.string().min(1).max(500), done: z.boolean() });

export const experimentCreate = z.object({
  title,
  goal: text,
  hypothesis: text,
  tasks: z.array(z.string().max(500)).max(50).optional(),
  metrics: metrics.optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
  researchId: z.uuid().optional(),
});
export const experimentPatch = z.object({
  title: title.optional(),
  goal: text.optional(),
  hypothesis: text.optional(),
  status: z.enum(EXPERIMENT_STATUSES).optional(),
  tasks: z.array(task).max(50).optional(),
  metrics: metrics.optional(),
  durationDays: z.number().int().min(1).max(365).nullable().optional(),
});
export const experimentQuery = z.object({ research: z.uuid().optional() });
export const watchBody = z.object({ watched: z.boolean() });
