# web

The `web` workspace is the Vue app founders and marketers use to start research, read the results and track experiments. Visual direction lives in [DESIGN.md](../../DESIGN.md).

## Tech stack

- Vue 3 with Vue Router and Pinia
- Vite, with `/api` proxied to the API in development
- Tailwind CSS v4, with tokens from DESIGN.md in `src/assets/main.css`
- Fraunces, IBM Plex Sans and IBM Plex Mono through Fontsource

## Prerequisites

- The API and worker running (`pnpm dev` from the repo root starts everything)

## Getting started

From the repo root:

```bash
pnpm --filter @vesper/web dev
```

Open http://localhost:5173.

## Scripts

| Script       | Description                                 |
| ------------ | ------------------------------------------- |
| `dev`        | Vite dev server                             |
| `build`      | Type-check, then build to `dist/`           |
| `build-only` | Build without type-checking                 |
| `preview`    | Serve the production build                  |
| `type-check` | `vue-tsc --build`                           |
| `lint`       | oxlint, then ESLint                         |

## Pages

| Route                          | Page                                                        |
| ------------------------------ | ----------------------------------------------------------- |
| `/`                            | New research: company, suggested competitors to pick from, advanced options |
| `/research`                    | Research history                                            |
| `/research/:id`                | Overview, with live progress while a run is going           |
| `/research/:id/competitors`    | Comparison matrix, pricing, shared strategies and gaps      |
| `/research/:id/strategy`       | Strategy pillars, insights and positioning timeline         |
| `/research/:id/channels`       | Channel signals, observed SEO structure and pricing         |
| `/research/:id/opportunities`  | All opportunities, each with a Create experiment action     |
| `/research/:id/changes`        | Changes since the previous run, and run history             |
| `/experiments`                 | Experiment workspace with status and task checklists        |
| `/monitor`                     | Watched companies and their material changes                |
| `/reports`                     | Markdown and JSON downloads                                 |
| `/settings`                    | Usage, analysis engines and data sources (read-only)        |

Evidence chips like `A3` open a drawer with the source, capture date, reliability and raw data for each claim.

## Project structure

```text
src/
├── api.ts          Typed API client and SSE progress
├── format.ts       Labels and date formatting
├── stores/         Research and evidence drawer state
├── components/     Cards, chips, drawer, progress, states
└── views/          Pages; research/ holds the six research tabs
```

## Related docs

- [Root README](../../README.md)
- [DESIGN.md](../../DESIGN.md)
- [api README](../api/README.md)
