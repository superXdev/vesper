# cli

The `cli` workspace contains the `vesper` command and the MCP server. Both call the Vesper API, so they show the same results as `web`.

## Prerequisites

- The API and worker running (`pnpm dev` from the repo root)

## Getting started

From the repo root:

```bash
pnpm vesper research linear.app --competitor shortcut.com
```

The command waits for the research to finish and prints the overview. Add `--no-wait` to return immediately.

## Commands

| Command                                         | Description                                          |
| ----------------------------------------------- | ---------------------------------------------------- |
| `vesper research <company> [-c <domain>]...`    | Research a company, with up to 4 competitors         |
| `vesper compare <company> <competitors...>`     | Research and print the competitor comparison         |
| `vesper show <company> [--compare]`             | Latest overview, or the comparison                   |
| `vesper refresh <company>`                      | Run again and print what changed                     |
| `vesper diff <company> [--all]`                 | Changes since the previous run                       |
| `vesper opportunities <company>`                | Opportunities with full experiment plans             |
| `vesper evidence <company> <refs...>`           | Evidence behind refs such as `A3 B7`                 |
| `vesper watch [<company>] [--off]`              | Follow a company, or list the watchlist              |
| `vesper list`                                   | All research, newest first                           |
| `vesper export <company> [-f md\|json] [-d brief\|detailed] [-o file]` | Download the report |
| `vesper mcp`                                    | Run the MCP server on stdio                          |

Add `--json` before the command for machine-readable output, for example `vesper --json show linear.app`. `<company>` accepts a domain or a research id.

## MCP server

The MCP server gives AI agents read-only access to finished research. To add it to Claude Code:

```bash
claude mcp add vesper -- node /absolute/path/to/Vesper/apps/cli/bin/vesper.js mcp
```

| Tool                   | Description                                                   |
| ---------------------- | ------------------------------------------------------------- |
| `list_research`        | Companies already researched                                  |
| `get_company_overview` | What they do, how they grow, top insights and opportunities   |
| `get_strategy`         | Strategy pillars, strongest signal, weakness and timeline     |
| `get_channel_analysis` | Per-channel signals, SEO structure and pricing                |
| `compare`              | Competitor matrix, shared strategies, gaps and outliers       |
| `get_changes`          | Changes since the previous snapshot                           |
| `get_opportunities`    | Opportunities with suggested experiments                      |
| `create_action_plan`   | Ranked test plan from the top opportunities (saves nothing)   |
| `get_evidence`         | Evidence for refs such as `A3`                                |
| `validate_claims`      | Checks that claims cite refs that exist                       |

All tools are marked read-only. Set `VESPER_MCP_ALLOW_RESEARCH=1` to also register `research_company` and `compare_competitors`, which start new research.

## Environment variables

| Name                        | Required | Default                  | Description                              |
| --------------------------- | -------- | ------------------------ | ---------------------------------------- |
| `VESPER_API_URL`            | No       | `http://127.0.0.1:3000`  | Where the API runs                       |
| `VESPER_MCP_ALLOW_RESEARCH` | No       | unset                    | `1` enables the research-starting tools  |
| `NO_COLOR`                  | No       | unset                    | Disables colored output                  |

## Project structure

```text
bin/vesper.js     Launcher (runs the TypeScript source through tsx)
src/
├── cli.ts        Commands
├── mcp.ts        MCP tools
├── client.ts     API client
└── render.ts     Terminal output
```

## Related docs

- [Root README](../../README.md)
- [api README](../api/README.md)
