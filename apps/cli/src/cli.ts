// Vesper CLI. Every command calls the Vesper API, so results match the web app exactly (spec §40).
import "./env.js";
import { writeFile } from "node:fs/promises";
import { Command, InvalidArgumentError, Option } from "commander";
import type { RunDetail, Scope } from "@vesper/core/types";
import { ApiError, client, findResearch, latestFinishedRun, waitForRun } from "./client.js";
import { bold, changeLines, comparison, dim, opportunityLines, overview, progressLine, researchList } from "./render.js";

const SCOPES: Scope[] = ["full", "strategy", "channels", "seo_content", "ads_creative", "pricing_positioning"];
const PROVIDERS = ["none", "anthropic", "openai", "openai-compatible", "claude-code", "codex"];

const program = new Command()
  .name("vesper")
  .description("Understand how competitors acquire customers, find the gaps, and turn them into experiments.")
  .option("--json", "print raw JSON instead of formatted text")
  .showHelpAfterError();

const json = () => Boolean(program.opts().json);
const print = (data: unknown, text: () => string) => console.log(json() ? JSON.stringify(data, null, 2) : text());

/** Show progress on one line in a terminal, or nothing when piped. */
function reporter() {
  const tty = process.stderr.isTTY && !json();
  let last = "";
  return {
    update(run: RunDetail) {
      const line = progressLine(run);
      if (!tty || line === last) return;
      last = line;
      process.stderr.write(`\r\x1b[2K${dim(line)}`);
    },
    end() {
      if (tty) process.stderr.write("\r\x1b[2K");
    },
  };
}

async function runAndShow(start: () => Promise<{ runId: string }>, view: (run: RunDetail) => string, opts: { wait: boolean }) {
  const { runId } = await start();
  if (!opts.wait) return print({ runId }, () => `Research started (run ${runId}). Check it with: vesper show <domain>`);
  const r = reporter();
  const run = await waitForRun(runId, x => r.update(x)).finally(() => r.end());
  if (!run.analysis) throw new Error(run.status === "cancelled" ? "The research was cancelled." : `The research failed: ${run.error ?? "no data could be retrieved for the target"}`);
  print(run, () => view(run));
}

async function requireRun(domain: string): Promise<RunDetail> {
  const r = await findResearch(domain);
  if (!r) throw new Error(`No research found for ${domain}. Start one with: vesper research ${domain}`);
  const run = await latestFinishedRun(r);
  if (!run?.analysis) throw new Error(`Research for ${domain} hasn't finished yet. Check progress with: vesper list`);
  return run;
}

const scopeOpt = new Option("-s, --scope <scope>", "what to research").choices(SCOPES).default("full");
const aiOpt = new Option("--ai <provider>", "analysis engine for this run (default: AI_PROVIDER)").choices(PROVIDERS);
const parseCompetitors = (v: string, prev: string[] = []) => {
  const next = [...prev, ...v.split(",").map(s => s.trim()).filter(Boolean)];
  if (next.length > 4) throw new InvalidArgumentError("Add up to 4 competitors.");
  return next;
};

program
  .command("research")
  .description("research a company, optionally against competitors")
  .argument("<company>", "company website, for example stripe.com")
  .option("-c, --competitor <domains>", "competitor website (repeat or comma-separate, up to 4)", parseCompetitors)
  .addOption(scopeOpt)
  .addOption(aiOpt)
  .option("--model <model>", "model for the AI engine")
  .option("--no-wait", "start the research and return immediately")
  .action((company: string, o) =>
    runAndShow(() => client.createResearch({ target: company, competitors: o.competitor, scope: o.scope, aiProvider: o.ai, aiModel: o.model }), overview, o),
  );

program
  .command("compare")
  .description("compare a company against 1 to 4 competitors")
  .argument("<company>", "the company you're analyzing")
  .argument("<competitors...>", "competitor websites")
  .addOption(aiOpt)
  .option("--no-wait", "start the research and return immediately")
  .action((company: string, competitors: string[], o) => {
    if (competitors.length > 4) throw new InvalidArgumentError("Add up to 4 competitors.");
    return runAndShow(() => client.createResearch({ target: company, competitors, aiProvider: o.ai }), comparison, o);
  });

program
  .command("show")
  .description("show the latest results for a company")
  .argument("<company>", "company website or research id")
  .option("--compare", "show the competitor comparison instead of the overview")
  .action(async (company: string, o) => {
    const run = await requireRun(company);
    print(run, () => (o.compare ? comparison(run) : overview(run)));
  });

program
  .command("refresh")
  .description("run a company's research again to capture changes")
  .argument("<company>", "company website or research id")
  .addOption(aiOpt)
  .option("--no-wait", "start the refresh and return immediately")
  .action(async (company: string, o) => {
    const r = await findResearch(company);
    if (!r) throw new Error(`No research found for ${company}. Start one with: vesper research ${company}`);
    await runAndShow(() => client.refresh(r.id, o.ai), run => [bold("What changed"), ...changeLines(run.analysis!)].join("\n"), o);
  });

program
  .command("diff")
  .description("what changed since the previous research of a company")
  .argument("<company>", "company website or research id")
  .option("--all", "include minor changes")
  .action(async (company: string, o) => {
    const run = await requireRun(company);
    const a = run.analysis!;
    const changes = o.all ? a.changes : a.changes.filter(c => c.material);
    print({ hasPrevious: a.hasPrevious, changes }, () => {
      if (!o.all) return [bold("What changed"), ...changeLines(a)].join("\n");
      if (!a.hasPrevious) return changeLines(a).join("\n");
      return [bold("All changes"), ...changes.map(c => `  ${c.material ? "●" : "○"} ${c.brand}: ${c.title}${c.before ? dim(` (${c.before} → ${c.after})`) : ""}`)].join("\n");
    });
  });

program
  .command("opportunities")
  .description("market opportunities and suggested experiments for a company")
  .argument("<company>", "company website or research id")
  .action(async (company: string) => {
    const run = await requireRun(company);
    print(run.analysis!.opportunities, () => [bold("Opportunities"), "", ...opportunityLines(run.analysis!.opportunities, true)].join("\n"));
  });

program
  .command("evidence")
  .description("show the evidence behind citation refs, for example A3 B7")
  .argument("<company>", "company website or research id")
  .argument("<refs...>", "evidence refs")
  .action(async (company: string, refs: string[]) => {
    const run = await requireRun(company);
    const items = await client.evidence(run.id, refs);
    print(items, () =>
      items.length
        ? items.map(e => `${bold(e.ref)} ${e.brand} · ${e.method} · ${e.reliability} reliability · captured ${e.observedAt.slice(0, 10)}\n  ${e.title}${e.url ? `\n  ${dim(e.url)}` : ""}`).join("\n\n")
        : `No evidence with refs ${refs.join(", ")} in the latest run.`,
    );
  });

program
  .command("watch")
  .description("follow a company in the watchlist, or list watched companies")
  .argument("[company]", "company website (omit to list the watchlist)")
  .option("--off", "stop watching")
  .action(async (company: string | undefined, o) => {
    if (!company) {
      const list = await client.monitor();
      return print(list, () =>
        list.length
          ? list.map(m => [`${bold(m.company.domain)} ${dim(m.lastCheckedAt ? `checked ${m.lastCheckedAt.slice(0, 10)}` : "not checked")}`, ...(m.changes.length ? m.changes.map(c => `  ● ${c.title}`) : [`  ${m.hasPrevious ? "No material changes." : "One snapshot so far."}`])].join("\n")).join("\n\n")
          : "Not watching any companies. Add one with: vesper watch stripe.com",
      );
    }
    const r = await findResearch(company);
    if (!r) throw new Error(`Research ${company} first: vesper research ${company}`);
    await client.watch(r.target.id, !o.off);
    print({ watched: !o.off }, () => (o.off ? `Stopped watching ${r.target.domain}.` : `Watching ${r.target.domain}. Run "vesper refresh ${r.target.domain}" to check for changes.`));
  });

program
  .command("list")
  .description("list your research, newest first")
  .action(async () => {
    const items = await client.listResearch();
    print(items, () => researchList(items));
  });

program
  .command("export")
  .description("export the latest report as Markdown or JSON")
  .argument("<company>", "company website or research id")
  .addOption(new Option("-f, --format <format>", "file format").choices(["md", "json"]).default("md"))
  .addOption(new Option("-d, --detail <level>", "report length").choices(["brief", "detailed"]).default("brief"))
  .option("-o, --out <file>", "write to a file instead of stdout")
  .action(async (company: string, o) => {
    const r = await findResearch(company);
    if (!r) throw new Error(`No research found for ${company}.`);
    const body = await client.export(r.id, o.format, o.detail);
    const text = typeof body === "string" ? body : JSON.stringify(body, null, 2);
    if (o.out) {
      await writeFile(o.out, text);
      console.error(`Wrote ${o.out}`);
    } else process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
  });

program
  .command("mcp")
  .description("run the read-only MCP server on stdio for AI agents")
  .action(async () => {
    const { startMcp } = await import("./mcp.js");
    await startMcp();
  });

program.parseAsync().catch(err => {
  const msg = err instanceof ApiError || err instanceof Error ? err.message : String(err);
  console.error(`vesper: ${msg}`);
  process.exit(1);
});
