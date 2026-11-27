# api

The `api` workspace is the Hono HTTP API and the BullMQ worker that runs research in the background. `web`, the CLI and the MCP server all go through it.

## Tech stack

- Hono on `@hono/node-server`, with zod validation on every route
- BullMQ on Redis for research jobs, and Redis pub/sub for progress events
- `@vesper/core` for collection and analysis, `@vesper/db` for storage

## Prerequisites

- PostgreSQL and Redis running (`docker compose up -d` from the repo root)
- Migrations applied (`pnpm db:migrate`)

## Getting started

From the repo root:

```bash
pnpm --filter @vesper/api dev
```

This starts the server on http://127.0.0.1:3000 and the worker in one terminal.

## Scripts

| Script         | Description                                  |
| -------------- | -------------------------------------------- |
| `dev`          | Server and worker in watch mode              |
| `dev:server`   | Server only, in watch mode                   |
| `dev:worker`   | Worker only, in watch mode                   |
| `start`        | Server and worker without watch mode         |
| `type-check`   | Type-check with `tsc`                        |

## Environment variables

See the table in the [root README](../../README.md#environment-variables). The `api` uses `DATABASE_URL`, `REDIS_URL`, `PORT`, `HOST`, `CORS_ORIGIN`, `WORKER_CONCURRENCY`, the `SCRAPECREATORS_*` keys and the AI provider keys.

## Routes

| Method   | Path                                  | Description                                        |
| -------- | ------------------------------------- | -------------------------------------------------- |
| `GET`    | `/api/health`                         | Health check                                       |
| `GET`    | `/api/providers`                      | Analysis engines and whether each is set up        |
| `POST`   | `/api/competitors/suggest`            | Ranked competitor suggestions for a company: `{ target, aiProvider?, aiModel? }`. Needs an AI engine; otherwise returns an empty list with a `note` |
| `GET`    | `/api/research`                       | All research, newest first                         |
| `POST`   | `/api/research`                       | Start research: `{ target, competitors?, scope?, aiProvider?, aiModel? }` |
| `GET`    | `/api/research/:id`                   | One research with its runs                         |
| `DELETE` | `/api/research/:id`                   | Delete a research that isn't running               |
| `POST`   | `/api/research/:id/refresh`           | Start a new run (409 if one is already running)    |
| `GET`    | `/api/research/:id/export`            | Report: `?format=md\|json&detail=brief\|detailed`  |
| `GET`    | `/api/runs/:id`                       | Run status, per-area progress and analysis         |
| `GET`    | `/api/runs/:id/events`                | Server-sent progress events until the run ends     |
| `POST`   | `/api/runs/:id/cancel`                | Cancel a queued or running run                     |
| `GET`    | `/api/runs/:id/evidence`              | Evidence items: `?refs=A1,B4&area=&domain=`        |
| `GET`    | `/api/experiments`                    | Experiments, optionally `?research=<id>`           |
| `POST`   | `/api/experiments`                    | Create an experiment by hand                       |
| `PATCH`  | `/api/experiments/:id`                | Update status, tasks or text                       |
| `DELETE` | `/api/experiments/:id`                | Delete an experiment                               |
| `POST`   | `/api/opportunities/:id/experiment`   | Create an experiment from an opportunity's plan    |
| `GET`    | `/api/monitor`                        | Watched companies and their material changes       |
| `PUT`    | `/api/companies/:id/watch`            | `{ watched: boolean }`                             |
| `GET`    | `/api/usage`                          | This month's runs, snapshots and credits           |

Errors return `{ "error": "<message>" }` with status 400, 404, 409 or 500.

## How a run works

1. `POST /api/research` saves the companies, creates a run with one snapshot per company, and queues a job keyed by the run id.
2. The worker collects all companies in parallel. Each research area (website, SEO, history, apps, paid, social, founders, community) is saved in its own transaction as soon as it finishes, and a progress event is published.
3. After collection, the worker runs the analysis and saves insights and opportunities.
4. The run ends as `completed`, `partial` (some areas couldn't be retrieved) or `failed` (nothing could be read for the target).

If the worker crashes, BullMQ retries the job up to 3 times. A retry skips areas already saved, so finished work isn't repeated. A database index allows only one active run per research.

## Tests

The tests use a separate database (`vesper_test`) and Redis database 15, so they don't touch dev data. Create the database once:

```bash
docker compose exec postgres psql -U vesper -d postgres -c 'CREATE DATABASE vesper_test'
pnpm --filter @vesper/api test
```

`TEST_DATABASE_URL` and `TEST_REDIS_URL` override the defaults.

`GET /api/runs/:id/evidence` returns at most 500 items and sets `X-Truncated: true` when more matched.

## Project structure

```text
src/
├── index.ts          HTTP server entry
├── worker.ts         BullMQ worker entry
├── app.ts            Routes
├── schemas.ts        Request validation (zod)
├── errors.ts         HttpError and database error helpers
├── mappers.ts        Row to DTO conversions
├── research.ts       Research and run creation, listing, deletion
├── runs.ts           Run reads, status and cancellation
├── evidence.ts       Evidence and content reads
├── workspace.ts      Experiments, monitoring and usage
├── run-events.ts     Server-sent run progress
├── run-processor.ts  Collects and analyzes one run (used by the worker)
├── worker-store.ts   Database writes made while a run is processed
└── queue.ts          Queue, cancel signal and progress pub/sub (one shared subscriber per process)
tests/                Integration tests against Postgres and Redis (pnpm --filter @vesper/api test)
```

## Related docs

- [Root README](../../README.md)
- [core README](../../packages/core/README.md)
- [db README](../../packages/db/README.md)
