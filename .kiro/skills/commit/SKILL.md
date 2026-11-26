---
name: commit
description: Write Conventional Commits messages and create commits for the Vesper monorepo. Use when committing changes, staging files, writing a commit message, or splitting work into multiple commits.
metadata:
  version: "1.0"
---

# Commit

Vesper uses [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/).

## Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Type

| Type       | Use for                                                    |
| ---------- | ---------------------------------------------------------- |
| `feat`     | A new user-facing feature                                  |
| `fix`      | A bug fix                                                  |
| `docs`     | Documentation only                                         |
| `refactor` | Code change that neither fixes a bug nor adds a feature    |
| `perf`     | Performance improvement                                    |
| `test`     | Adding or fixing tests                                     |
| `build`    | Build system, dependencies, Turborepo or pnpm config       |
| `ci`       | CI configuration and scripts                               |
| `style`    | Formatting only, no code meaning changes                   |
| `chore`    | Maintenance that fits nowhere else                         |
| `revert`   | Reverts a previous commit                                  |

### Scope

Use the workspace or area the change touches:

| Scope   | Path                         |
| ------- | ---------------------------- |
| `web`   | `apps/web` (Vue frontend)    |
| `api`   | `apps/api` (Hono backend)    |
| `<pkg>` | `packages/<pkg>`, the folder name |
| `repo`  | Root config: `turbo.json`, `pnpm-workspace.yaml`, root `package.json` |
| `deps`  | Dependency updates only      |
| `kiro`  | `.kiro/` skills and steering |

If a change spans several workspaces for one purpose, omit the scope or use the main one. If it spans several workspaces for different purposes, split it into separate commits.

### Subject

- Imperative mood: "add", not "added" or "adds".
- Lowercase first letter, no trailing period.
- 50 characters or fewer, 72 at most.
- Say what changes, not which files changed.

### Body

- Optional. Add it when the reason for the change is not obvious from the subject.
- Explain why the change is needed and any trade-offs. The diff already shows what changed.
- Wrap lines at 72 characters. Leave one blank line after the subject.

### Footer

- `BREAKING CHANGE: <description>` for incompatible changes. Also add `!` after the type or scope: `feat(api)!: ...`.
- Issue references: `Closes #12`, `Refs #34`.

## Workflow

1. Run `git status` and `git diff --staged`. If nothing is staged, run `git diff` and ask the user which changes to include. Don't stage everything by default.
2. Check the diff for secrets, `.env` files, debug logs and unrelated changes. Report anything suspicious before committing.
3. If the diff contains unrelated changes, propose splitting it into several commits and list which files go in each.
4. Before committing, run checks for the affected workspaces:
   - `pnpm turbo run type-check lint --filter=@vesper/<workspace>` (for example `--filter=@vesper/api`)
   - Report failures instead of committing over them.
5. Write the message using the format above and show it to the user.
6. Commit with `git commit -F -` (heredoc) so multi-line messages keep their formatting.
7. Don't push, amend, rebase or force-push unless the user asks.

## Examples

```
feat(api): add health check endpoint
```

```
fix(web): keep auth state after page reload

Pinia store was initialized before the session cookie was read,
so the user appeared logged out on every refresh.

Closes #18
```

```
build(repo): cache type-check task in turbo
```

```
feat(api)!: prefix all routes with /api/v1

BREAKING CHANGE: clients must update base URLs from /api to /api/v1.
```

## Avoid

- `update files`, `fix stuff`, `WIP`, `misc changes`
- Listing file names in the subject
- Mixing a refactor and a feature in one commit
