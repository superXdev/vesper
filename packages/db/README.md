# db

The `db` workspace holds the PostgreSQL schema, migrations and the shared Drizzle client.

## Getting started

From the repo root, with `docker compose up -d` running:

```bash
pnpm db:migrate
```

## Scripts

| Script        | Description                                         |
| ------------- | --------------------------------------------------- |
| `db:migrate`  | Apply migrations in `migrations/`                   |
| `db:generate` | Generate a migration from changes to `src/schema.ts` |
| `db:studio`   | Open Drizzle Studio                                 |
| `type-check`  | Type-check with tsc                                 |

## Data model

```text
Workspace
 └── Project
      └── Research (target + competitors, scope)
           └── Run (one per start or refresh, holds the analysis)
                ├── Snapshot (one per company)
                │    ├── SourceRun (one per research area)
                │    ├── Evidence
                │    └── Unknown
                ├── Insight
                └── Opportunity
Experiment (workspace-level, linked to an opportunity)
Company (saved per workspace, deduplicated by domain)
```

The MVP uses a single default workspace and project, created on first use.

## Environment variables

| Name                 | Required | Default | Description                   |
| -------------------- | -------- | ------- | ----------------------------- |
| `DATABASE_URL`       | Yes      | none    | PostgreSQL connection string  |
| `DATABASE_POOL_SIZE` | No       | `10`    | Connection pool size          |

## Related docs

- [Root README](../../README.md)
- [api README](../../apps/api/README.md)
