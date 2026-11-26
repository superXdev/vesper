# core

The `core` workspace holds the research pipeline: collectors that read public sources, the rule-based analysis, the AI providers and the types shared by every app.

## Tech stack

- TypeScript, run directly through tsx (no build step)
- undici with a DNS-level SSRF guard for all fetches
- Anthropic and OpenAI SDKs, plus the Claude Code and Codex CLIs
- zod for AI output validation, Vitest for tests

## Getting started

From the repo root:

```bash
pnpm --filter @vesper/core test
```

## Scripts

| Script       | Description         |
| ------------ | ------------------- |
| `type-check` | Type-check with tsc |
| `test`       | Run Vitest          |

## Pipeline

Before research starts, `discoverCompetitors()` (`src/discover/competitors.ts`) suggests the closest competitors so the user can pick who to compare. It reads the target's homepage, runs two Google searches through Scrape Creators when a key is set, and asks the chosen AI provider for a ranked list. It drops the target, duplicates and domains that don't resolve. Without an AI provider it returns no suggestions.

1. **Collect** (`src/collect`). `collectCompany()` runs eight areas per company in parallel and reports each area as it finishes, so the worker can save it. Each evidence item gets a ref (`A1` for the target, `B1`, `C1` for competitors), a method and a reliability level.
2. **Profile** (`src/analyze/profile.ts`). Turns evidence into channel signals, pricing, SEO structure, strategy pillars and rule-based insights.
3. **Compare** (`src/analyze/compare.ts`). Builds the competitor matrix, finds shared strategies, differentiators and gaps, proposes opportunities with experiment plans, and detects changes against the previous snapshot.
4. **AI refinement** (`src/analyze/ai.ts`, optional). Sends compact evidence to the chosen provider, requires a JSON reply matching a schema, and drops any claim whose evidence refs don't exist.

## Evidence rules

- A source that wasn't checked becomes an unknown with a reason, never a negative result.
- A channel shows "No result" only when it was checked and nothing meaningful was found.
- Opportunities never come from an area the target wasn't checked in.
- Scraped text is passed to AI providers as untrusted data inside an `<evidence>` block.

## Environment variables

| Name                         | Required | Default            | Description                          |
| ---------------------------- | -------- | ------------------ | ------------------------------------ |
| `SCRAPECREATORS_API_KEY`     | No       | none               | Enables paid sources                 |
| `SCRAPECREATORS_MAX_CREDITS` | No       | `50`               | Credit cap per company per run       |
| `VESPER_CACHE_DIR`           | No       | `~/.cache/vesper`  | Cache for Scrape Creators responses  |
| `VESPER_CACHE_TTL_HOURS`     | No       | `24`               | Cache lifetime                       |
| `AI_CLI_TIMEOUT_MS`          | No       | `600000`           | Timeout for Claude Code and Codex    |

The AI provider variables are listed in the [root README](../../README.md#environment-variables).

## Project structure

```text
src/
├── collect/        Collectors (ported from reverse-engineer-marketing)
├── analyze/        Profile, comparison, opportunities, AI validation
├── ai/             Provider adapters
├── report/         Markdown report
├── dto.ts          API response types
└── types.ts        Browser-safe entry (@vesper/core/types)
tests/              Parser, analysis and AI validation tests
```

## Related docs

- [Root README](../../README.md)
- [api README](../../apps/api/README.md)
