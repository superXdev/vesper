// Browser-safe type entry point (`@vesper/core/types`).
export type * from "./analyze/types.js";
export type * from "./dto.js";
export type { ChannelScore } from "./analyze/scorecard.js";
export { TERMINAL } from "./dto.js";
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
