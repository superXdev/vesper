// Browser-safe type entry point (`@vesper/core/types`).
export type * from "./analyze/types.js";
export type * from "./dto.js";
export type { ChannelScore } from "./analyze/scorecard.js";
export type { Discovered } from "./collect/context.js";
export type { ContentItem } from "./collect/evidence.js";
export type { LogoCandidate } from "./collect/sources/html.js";
export type { Founder } from "./collect/sources/people.js";
export type { CompanyIdentity } from "./collect/collect.js";
export { ACTIVE, AREA_STATUSES, EXPERIMENT_STATUSES, FINISHED_OK, RUN_STATUSES, SCOPES, TERMINAL } from "./dto.js";
export * from "./refs.js";
export const AREA_LABELS: Record<string, string> = {
  website: "Analyzing website & positioning",
  seo: "Mapping SEO & content structure",
  history: "Reading positioning history",
  apps: "Checking apps & launches",
  paid: "Looking at ads",
  social: "Checking social channels",
  founders: "Finding founders & team",
  community: "Checking community & Reddit",
};
