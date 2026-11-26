---
name: docs
description: Write or update Vesper documentation with a consistent structure and style. Use when creating or editing README files, guides, API endpoint docs, architecture decision records, or anything under docs/, or when code changes make existing docs out of date.
metadata:
  version: "1.0"
---

# Docs

## Where docs live

| Doc                           | Location                          | Template                     |
| ----------------------------- | --------------------------------- | ---------------------------- |
| Project overview              | `README.md`                       | `assets/readme.md`           |
| Workspace overview            | `apps/<app>/README.md`, `packages/<pkg>/README.md` | `assets/readme.md` |
| Guides and how-tos            | `docs/guides/<topic>.md`          | `assets/guide.md`            |
| API reference (Hono routes)   | `docs/api/<resource>.md`          | `assets/api-endpoint.md`     |
| Architecture decisions        | `docs/adr/NNNN-<title>.md`        | `assets/adr.md`              |

- File names: lowercase kebab-case (`local-setup.md`), except `README.md` and `CHANGELOG.md`.
- ADR numbers are four digits and increase by one (`0001`, `0002`). Never renumber or delete an ADR. Mark it `Superseded by NNNN` instead.
- When adding a file under `docs/`, link it from `docs/README.md`. Create that index if it doesn't exist.

## Workflow

### Writing a new doc

1. Pick the doc type from the table above and copy its template from `assets/`.
2. Read the code being documented. Every command, path, env var, route and default value must match the code. Don't document behavior you haven't verified.
3. Fill every section of the template. Delete a section only if it doesn't apply, and never leave placeholder text.
4. Follow the style rules in `references/style-guide.md`.
5. Run the checks in "Before finishing".

### Updating an existing doc

1. Find docs affected by the code change: `rg -l "<route|env var|command|function name>" README.md docs apps packages --glob '*.md'`.
2. Update only the parts that are now wrong or missing. Keep the existing structure unless it breaks the template.
3. If the change affects setup, scripts, or env vars, update the root `README.md` and the workspace `README.md`.
4. If the change is user-facing, add an entry to `CHANGELOG.md` under `## [Unreleased]`, if that file exists.

## Before finishing

- [ ] Headings follow the template and step down one level at a time (`#` → `##` → `###`).
- [ ] Every code block has a language tag (`bash`, `ts`, `vue`, `json`, `http`).
- [ ] Commands run from the stated directory. Use `pnpm`, never `npm` or `yarn`.
- [ ] Relative links resolve: `rg -o '\]\(([^)#]+)' <file>` and check each path exists.
- [ ] Env vars are listed in a table with name, required, default and description.
- [ ] No TODOs, placeholders or `<angle-bracket>` template text left.

## Style

Read `references/style-guide.md` before writing. Key rules:

- Write for a developer new to the repo. State the goal of the page in its first sentence.
- Use short sentences, active voice and second person ("Run", "you").
- Use one term per concept. Use `web` and `api` for the apps, matching their folder names.
