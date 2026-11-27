// Evidence refs ("A12"): a company prefix plus a sequence number, unique within a run.
// Browser-safe: used by the API, worker, CLI and MCP server.

/** "A" is the target, "B"… the competitors, in research order. */
export const REF_PREFIXES = ["A", "B", "C", "D", "E"] as const;
export type RefPrefix = (typeof REF_PREFIXES)[number];

/** A ref as users and models may type it (case-insensitive). */
export const REF_PATTERN = /^[A-Ea-e]\d{1,5}$/;

export const formatRef = (prefix: string, seq: number): string => `${prefix}${seq}`;

export function parseRef(ref: string): { prefix: string; seq: number } | null {
  if (!REF_PATTERN.test(ref)) return null;
  return { prefix: ref[0]!.toUpperCase(), seq: Number(ref.slice(1)) };
}

/** Prefix first, then sequence as a number: A2 before A10 before B1. */
export const compareRefs = (a: string, b: string): number => a.localeCompare(b, "en", { numeric: true });
