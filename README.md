# Vesper

Vesper researches a company and up to 4 competitors from public information, then shows how they appear to acquire customers, where the market is underserved, and which experiments to run next. This page covers what Vesper does, how to run it locally, and how the repo is organized.

Every insight cites the evidence it came from (refs like `A3`), and anything Vesper couldn't check is shown as "Not checked", never as a negative result.

## Tech stack

- [Turborepo](https://turborepo.com) and pnpm workspaces for the monorepo
- [Vue](https://vuejs.org) 3, Vite and Tailwind CSS v4 for `web`
- [Hono](https://hono.dev) on Node for `api`
- [BullMQ](https://bullmq.io) on Redis for background research jobs
- PostgreSQL with [Drizzle ORM](https://orm.drizzle.team) for storage
- [Model Context Protocol](https://modelcontextprotocol.io) SDK for the MCP server

## Prerequisites

- Node.js 24.12 or later
- pnpm 10.28 (the version in `package.json` `packageManager`)
- Docker with Compose, for PostgreSQL and Redis

## Getting started

From the repo root:

1. Install dependencies.

   ```bash
   pnpm install
   ```

2. Create your environment file.

   ```bash
   cp .env.example .env
   ```

3. Start PostgreSQL (port 5433) and Redis (port 6380). The ports are offset so they don't collide with local instances on the default ports.

   ```bash
   docker compose up -d
   ```

4. Create the database tables.

   ```bash
   pnpm db:migrate
   ```

5. Start the API, the worker and the web app.

   ```bash
   pnpm dev
   ```

Open http://localhost:5173 and enter a company website, for example `linear.app`.

To check the API is up:

```bash
curl http://localhost:3000/api/health
```

```text
{"status":"ok"}
```

## Scripts

Run these from the repo root.

| Script            | Description                                                       |
| ----------------- | ----------------------------------------------------------------- |
| `pnpm dev`        | Start `api` (server and worker) and `web` in watch mode           |
| `pnpm build`      | Build `web` for production                                        |
| `pnpm type-check` | Type-check every workspace                                        |
| `pnpm lint`       | Lint `web` with oxlint and ESLint                                 |
| `pnpm test`       | Run the `core` test suite (Vitest)                                |
| `pnpm db:migrate` | Apply database migrations                                         |
| `pnpm db:generate`| Generate a migration after changing `packages/db/src/schema.ts`   |
| `pnpm vesper`     | Run the CLI, for example `pnpm vesper list`                       |

## Environment variables

All apps read `.env` at the repo root. Values already set in the shell take priority.

| Name                          | Required | Default                                         | Description |
| ----------------------------- | -------- | ----------------------------------------------- | ----------- |
| `DATABASE_URL`                | Yes      | none                                            | PostgreSQL connection string. `.env.example` points at the Compose service. |
| `REDIS_URL`                   | Yes      | none                                            | Redis connection string for the job queue and progress events. |
| `PORT`                        | No       | `3000`                                          | API port. |
| `HOST`                        | No       | `127.0.0.1`                                     | API bind address. The API has no authentication yet, so keep it on loopback. |
| `CORS_ORIGIN`                 | No       | `http://localhost:5173`                         | Allowed browser origins, comma-separated. |
| `WORKER_CONCURRENCY`          | No       | `2`                                             | Research runs one worker processes in parallel. |
| `VESPER_API_URL`              | No       | `http://127.0.0.1:3000`                         | API address used by the CLI and MCP server. |
| `SCRAPECREATORS_API_KEY`      | No       | none                                            | Unlocks ad libraries, social stats, founders and Reddit. Without it those areas show as "Not checked". |
| `SCRAPECREATORS_MAX_CREDITS`  | No       | `50`                                            | Credit cap per company per run. |
| `AI_PROVIDER`                 | No       | `none`                                          | Default analysis engine: `none`, `anthropic`, `openai`, `openai-compatible`, `claude-code` or `codex`. |
| `AI_MODEL`                    | No       | Provider default                                | Model for the chosen provider. Required for `openai-compatible`. |
| `ANTHROPIC_API_KEY`           | For `anthropic` | none                                     | Anthropic API key. |
| `OPENAI_API_KEY`              | For `openai`    | none                                     | OpenAI API key. |
| `OPENAI_COMPATIBLE_BASE_URL`  | For `openai-compatible` | none                             | Base URL of an OpenAI-compatible server, such as OpenRouter or Ollama. |
| `OPENAI_COMPATIBLE_API_KEY`   | No       | none                                            | Key for the OpenAI-compatible server, if it needs one. |
| `VESPER_MCP_ALLOW_RESEARCH`   | No       | unset                                           | Set to `1` to let MCP clients start new research. |

## Analysis engines

Vesper always runs a rule-based analysis. An AI engine, when configured, adds positioning and cross-source insights on top. The AI only sees normalized evidence, must cite evidence refs for every claim, and claims that cite refs that don't exist are discarded. If the AI call fails, the rule-based result is used.

| `AI_PROVIDER`       | How it runs                                             | Billing                    |
| ------------------- | ------------------------------------------------------- | -------------------------- |
| `none`              | Rule-based only                                         | Free                       |
| `anthropic`         | Anthropic Messages API with structured output           | Per token                  |
| `openai`            | OpenAI Chat Completions with a JSON schema              | Per token                  |
| `openai-compatible` | Any OpenAI-compatible server at `OPENAI_COMPATIBLE_BASE_URL` | Depends on the server |
| `claude-code`       | Your installed `claude` CLI, with no tools or MCP servers | Your Claude subscription |
| `codex`             | Your installed `codex` CLI in a read-only sandbox       | Your ChatGPT subscription  |

For `claude-code` and `codex`, Vesper removes `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` from the CLI's environment so your subscription login is used. You can also pick an engine per research under **Advanced options** in `web`, or with `--ai` in the CLI.

## Project structure

```text
.
├── apps/
│   ├── api/        Hono API and BullMQ worker
│   ├── cli/        vesper CLI and read-only MCP server
│   └── web/        Vue web app
├── packages/
│   ├── core/       Collectors, analysis, AI providers, shared types
│   └── db/         Drizzle schema and migrations
├── docker-compose.yml
├── DESIGN.md       Visual direction for web
└── turbo.json
```

## Related docs

- [api README](apps/api/README.md): routes, worker and progress events
- [cli README](apps/cli/README.md): commands and MCP setup
- [web README](apps/web/README.md): pages and design tokens
- [core README](packages/core/README.md): research pipeline and evidence model
- [db README](packages/db/README.md): data model and migrations
- [DESIGN.md](DESIGN.md): palette, typography and motion

## Credits

The collectors in `packages/core/src/collect` are adapted from [reverse-engineer-marketing](https://github.com/dansugc/reverse-engineer-marketing) (MIT). Its license is in `packages/core/LICENSE.reverse-engineer-marketing`.
