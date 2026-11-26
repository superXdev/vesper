# Vesper documentation style guide

## Voice

- Address the reader as "you". Use the imperative for steps: "Run `pnpm dev`."
- Use active voice: "The API returns a 404", not "A 404 is returned".
- Use present tense: "The proxy forwards requests", not "will forward".
- One idea per sentence. Split sentences longer than about 25 words.
- Don't write "simply", "just", "easy" or "obviously".
- No marketing language. Describe what the thing does.

## Structure

- One `#` H1 per file, matching the page title.
- The first paragraph says what the page covers and who it is for, in one or two sentences.
- Use sentence case for headings: "Local setup", not "Local Setup".
- Don't skip heading levels. Don't go deeper than `###` unless the page is long reference material.
- Put prerequisites before steps. Put troubleshooting at the end.
- Use numbered lists for ordered steps and bullet lists for everything else.
- Use a table when items share three or more attributes.

## Formatting

| Element              | Format                     | Example                       |
| -------------------- | -------------------------- | ----------------------------- |
| Files and folders    | Inline code                | `apps/api/src/index.ts`       |
| Commands             | Code block with `bash`     | see below                     |
| Env vars             | Inline code, uppercase     | `CORS_ORIGIN`                 |
| UI labels            | Bold                       | Click **Save**                |
| Routes               | Method and path in code    | `GET /api/health`             |
| Placeholders         | Angle brackets in code     | `pnpm --filter @vesper/<app>` |
| Key terms, first use | Italic, once               | a *workspace* is ...          |

Command blocks show only the command, without a `$` prompt. Show output in a separate `text` block when it matters:

```bash
curl http://localhost:3000/api/health
```

```text
{"status":"ok"}
```

- Prefix a command with `cd` or say "from the repo root" when the working directory matters.
- Code samples must compile and match the current code. Shorten them with `// ...`, not by inventing APIs.

## Admonitions

Use GitHub alert syntax, and use it sparingly:

```markdown
> [!NOTE]
> Extra context the reader may need.

> [!WARNING]
> Something that can break the setup or lose data.
```

## Terminology

| Use               | Not                                       |
| ----------------- | ----------------------------------------- |
| `web` (package `@vesper/web`) | frontend app, client, UI app  |
| `api` (package `@vesper/api`) | backend, server app           |
| workspace         | package (when meaning an app or package in the monorepo) |
| repo root         | project root, top level                   |
| Turborepo / `turbo` | turbopack, turbo repo                   |
| pnpm              | PNPM, npm                                 |
| Vue, Hono, Vite   | vue.js, HonoJS, vite                      |

## Links

- Use relative links inside the repo: `[local setup](../guides/local-setup.md)`.
- Link text describes the target. Don't write "click here".
- Link to external docs for libraries instead of copying their content.
