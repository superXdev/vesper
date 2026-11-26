// AI providers. All return raw JSON text for one schema; validation happens in analyze/ai.ts.
// - anthropic / openai / openai-compatible: API keys from env.
// - claude-code / codex: the locally installed CLIs, billed to the user's subscription.
//   API-key env vars are stripped so the subscription login is used, and the CLIs run
//   in a scratch dir with no tools, MCP servers or project settings (pattern from
//   reverse-engineer-marketing/src/engines.ts, MIT).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { ProviderInfo } from "../dto.js";

export type ProviderId = "none" | "anthropic" | "openai" | "openai-compatible" | "claude-code" | "codex";
export const PROVIDERS: ProviderId[] = ["none", "anthropic", "openai", "openai-compatible", "claude-code", "codex"];

export interface CompleteRequest {
  system: string;
  user: string;
  /** JSON Schema the reply must match. */
  schema: Record<string, unknown>;
  model?: string;
  signal?: AbortSignal;
  onStatus?: (msg: string) => void;
}

export interface Provider {
  id: ProviderId;
  label: string;
  defaultModel?: string;
  complete(req: CompleteRequest): Promise<{ text: string; model: string }>;
}

export type { ProviderInfo } from "../dto.js";

const DEFAULTS: Partial<Record<ProviderId, string>> = {
  anthropic: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
  openai: process.env.OPENAI_MODEL || "gpt-6-sol",
};

// The model name becomes a CLI argument for subscription providers: never let it look like a flag.
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:/\[\]@-]{0,120}$/;
function checkModel(model?: string): string | undefined {
  if (model && !MODEL_RE.test(model)) throw new Error("Invalid model name");
  return model || undefined;
}

export function providerFromEnv(id = (process.env.AI_PROVIDER || "none") as ProviderId, model = process.env.AI_MODEL || undefined): Provider | null {
  if (!PROVIDERS.includes(id)) throw new Error(`Unknown AI_PROVIDER "${id}". Use one of: ${PROVIDERS.join(", ")}`);
  checkModel(model);
  switch (id) {
    case "none":
      return null;
    case "anthropic":
      return anthropic(model);
    case "openai":
      return openai("openai", model);
    case "openai-compatible":
      return openai("openai-compatible", model);
    case "claude-code":
      return claudeCode(model);
    case "codex":
      return codex(model);
  }
}

export async function detectProviders(): Promise<ProviderInfo[]> {
  const [claude, cx] = await Promise.all([cliVersion("claude"), cliVersion("codex")]);
  const compat = process.env.OPENAI_COMPATIBLE_BASE_URL;
  return [
    { id: "none", label: "Deterministic only", available: true, detail: "Rule-based analysis, no AI" },
    { id: "anthropic", label: "Anthropic API", available: Boolean(process.env.ANTHROPIC_API_KEY), detail: process.env.ANTHROPIC_API_KEY ? `ANTHROPIC_API_KEY set · ${DEFAULTS.anthropic}` : "Set ANTHROPIC_API_KEY" },
    { id: "openai", label: "OpenAI API", available: Boolean(process.env.OPENAI_API_KEY), detail: process.env.OPENAI_API_KEY ? `OPENAI_API_KEY set · ${DEFAULTS.openai}` : "Set OPENAI_API_KEY" },
    { id: "openai-compatible", label: "OpenAI-compatible", available: Boolean(compat && process.env.AI_MODEL), detail: compat ? `${safeHost(compat)}${process.env.AI_MODEL ? ` · ${process.env.AI_MODEL}` : " · set AI_MODEL"}` : "Set OPENAI_COMPATIBLE_BASE_URL and AI_MODEL" },
    { id: "claude-code", label: "Claude Code", available: Boolean(claude), detail: claude ? `${claude} · your Claude subscription` : "claude CLI not installed" },
    { id: "codex", label: "Codex", available: Boolean(cx), detail: cx ? `${cx} · your ChatGPT subscription` : "codex CLI not installed" },
  ];
}

const safeHost = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return "invalid URL";
  }
};

function cliVersion(bin: string): Promise<string | null> {
  return new Promise(resolve => {
    const p = spawn(bin, ["--version"], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    const timer = setTimeout(() => (p.kill(), resolve(null)), 8000);
    p.stdout.on("data", d => (out += d));
    p.on("error", () => (clearTimeout(timer), resolve(null)));
    p.on("close", code => (clearTimeout(timer), resolve(code === 0 ? out.trim().split("\n")[0]!.slice(0, 60) : null)));
  });
}

// ---- API providers ---------------------------------------------------------------

function anthropic(model?: string): Provider {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("AI_PROVIDER=anthropic needs ANTHROPIC_API_KEY");
  const client = new Anthropic({ apiKey: key, baseURL: process.env.ANTHROPIC_BASE_URL || undefined });
  const m = model ?? DEFAULTS.anthropic!;
  return {
    id: "anthropic",
    label: "Anthropic API",
    defaultModel: m,
    async complete(req) {
      const res = await client.messages.create(
        {
          model: req.model ?? m,
          max_tokens: 16_000,
          system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: req.user }],
          output_config: { format: { type: "json_schema", schema: req.schema } },
        },
        { signal: req.signal },
      );
      if (res.stop_reason === "refusal") throw new Error("The model declined this request");
      const text = res.content.flatMap(b => (b.type === "text" ? [b.text] : [])).join("");
      return { text, model: res.model };
    },
  };
}

function openai(kind: "openai" | "openai-compatible", model?: string): Provider {
  const compat = kind === "openai-compatible";
  const baseURL = compat ? process.env.OPENAI_COMPATIBLE_BASE_URL : process.env.OPENAI_BASE_URL || undefined;
  const apiKey = compat ? process.env.OPENAI_COMPATIBLE_API_KEY || "not-needed" : process.env.OPENAI_API_KEY;
  if (compat && !baseURL) throw new Error("AI_PROVIDER=openai-compatible needs OPENAI_COMPATIBLE_BASE_URL");
  if (!compat && !apiKey) throw new Error("AI_PROVIDER=openai needs OPENAI_API_KEY");
  const m = model ?? (compat ? undefined : DEFAULTS.openai);
  if (!m) throw new Error("AI_PROVIDER=openai-compatible needs AI_MODEL");
  const client = new OpenAI({ apiKey, baseURL });
  return {
    id: kind,
    label: compat ? `OpenAI-compatible (${safeHost(baseURL!)})` : "OpenAI API",
    defaultModel: m,
    async complete(req) {
      // Compatible gateways often ignore response_format, so the JSON contract must also be in the prompt.
      const system = compat ? `${req.system}\n\n${jsonInstruction(req.schema)}` : req.system;
      const params = {
        model: req.model ?? m,
        messages: [
          { role: "system" as const, content: system },
          { role: "user" as const, content: req.user },
        ],
      };
      // Strict JSON schema first; many compatible servers only support json_object, so fall back.
      let res;
      try {
        res = await client.chat.completions.create({ ...params, response_format: { type: "json_schema", json_schema: { name: "analysis", schema: req.schema, strict: false } } }, { signal: req.signal });
      } catch (err) {
        if (!compat || req.signal?.aborted) throw err;
        req.onStatus?.("Server rejected json_schema, retrying with json_object");
        res = await client.chat.completions.create(
          { ...params, messages: [params.messages[0]!, { role: "user", content: `${req.user}\n\nReply with one JSON object matching this JSON Schema:\n${JSON.stringify(req.schema)}` }], response_format: { type: "json_object" } },
          { signal: req.signal },
        );
      }
      const choice = res.choices[0];
      if (choice?.message?.refusal) throw new Error(`The model declined: ${choice.message.refusal}`);
      let text = choice?.message?.content ?? "";
      // One repair turn if the server still answered in prose or Markdown.
      if (compat && !looksLikeJson(text) && !req.signal?.aborted) {
        req.onStatus?.("AI reply was not JSON, asking the model to reformat it");
        const retry = await client.chat.completions.create(
          {
            ...params,
            messages: [
              ...params.messages,
              { role: "assistant", content: text },
              { role: "user", content: "That reply was not JSON. Return the same analysis as one JSON object matching the schema. No Markdown, no code fences, no other text." },
            ],
          },
          { signal: req.signal },
        );
        text = retry.choices[0]?.message?.content ?? text;
      }
      return { text, model: res.model };
    },
  };
}

function jsonInstruction(schema: Record<string, unknown>): string {
  return `Output format: reply with exactly one JSON object that matches this JSON Schema. Do not use Markdown, code fences or any text outside the JSON.\n${JSON.stringify(schema)}`;
}

/** True if the text is, or contains, a parseable JSON object (the same leniency as analyze/ai.ts). */
function looksLikeJson(text: string): boolean {
  const t = text.trim();
  const candidate = t.startsWith("{") ? t : t.match(/\{[\s\S]*\}/)?.[0];
  if (!candidate) return false;
  try {
    JSON.parse(candidate);
    return true;
  } catch {
    return false;
  }
}

// ---- Subscription CLIs -------------------------------------------------------------

function envWithout(...keys: string[]): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const k of keys) delete env[k];
  return env;
}

function scratch(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "vesper-ai-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const CLI_TIMEOUT_MS = Number(process.env.AI_CLI_TIMEOUT_MS ?? 600_000);

function claudeCode(model?: string): Provider {
  return {
    id: "claude-code",
    label: "Claude Code",
    defaultModel: model,
    complete(req) {
      const m = checkModel(req.model ?? model);
      const args = [
        "-p",
        "--output-format", "stream-json",
        "--verbose",
        "--tools", "",
        "--no-session-persistence",
        "--strict-mcp-config",
        "--setting-sources", "",
        "--system-prompt", req.system,
        "--json-schema", JSON.stringify(req.schema),
      ];
      if (m) args.push("--model", m);
      const { dir, cleanup } = scratch();
      return new Promise((resolve, reject) => {
        const p = spawn("claude", args, { cwd: dir, env: envWithout("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"), signal: req.signal, timeout: CLI_TIMEOUT_MS });
        let usedModel = m ?? "claude-code";
        let result: string | undefined;
        let structured: unknown;
        let error: string | undefined;
        let stderr = "";
        p.stderr.on("data", d => (stderr = (stderr + d).slice(-2000)));
        createInterface({ input: p.stdout }).on("line", line => {
          let msg: any;
          try {
            msg = JSON.parse(line);
          } catch {
            return;
          }
          if (msg.type === "system" && msg.subtype === "init") {
            usedModel = msg.model ?? usedModel;
            req.onStatus?.(`Claude Code (${usedModel}) is analyzing`);
          } else if (msg.type === "result") {
            if (msg.is_error) error = String(msg.result || msg.subtype || "Claude Code failed");
            else {
              result = msg.result;
              structured = msg.structured_output;
            }
          }
        });
        p.on("error", err => (cleanup(), reject(err)));
        p.on("close", code => {
          cleanup();
          const text = structured != null ? JSON.stringify(structured) : (result ?? "").trim();
          if (error) reject(new Error(error));
          else if (!text) reject(new Error(`Claude Code exited ${code} with no output${stderr ? `: ${stderr.trim().slice(-400)}` : ""}`));
          else resolve({ text, model: usedModel });
        });
        p.stdin.end(req.user);
      });
    },
  };
}

function codex(model?: string): Provider {
  return {
    id: "codex",
    label: "Codex",
    defaultModel: model,
    complete(req) {
      const m = checkModel(req.model ?? model);
      const { dir, cleanup } = scratch();
      const schemaFile = join(dir, "schema.json");
      writeFileSync(schemaFile, JSON.stringify(req.schema));
      const args = ["exec", "--skip-git-repo-check", "--ephemeral", "--ignore-user-config", "--ignore-rules", "-s", "read-only", "--json", "--output-schema", schemaFile];
      if (m) args.push("-m", m);
      args.push("-");
      const prompt = [
        "<instructions>",
        req.system,
        "</instructions>",
        "",
        req.user,
        "",
        "Do not run shell commands or read files. Everything you need is above. Reply with only the JSON object.",
      ].join("\n");
      return new Promise((resolve, reject) => {
        const p = spawn("codex", args, { cwd: dir, env: envWithout("OPENAI_API_KEY"), signal: req.signal, timeout: CLI_TIMEOUT_MS });
        let last = "";
        let failure: string | undefined;
        let stderr = "";
        p.stderr.on("data", d => (stderr = (stderr + d).slice(-2000)));
        req.onStatus?.("Codex is analyzing");
        createInterface({ input: p.stdout }).on("line", line => {
          let msg: any;
          try {
            msg = JSON.parse(line);
          } catch {
            return;
          }
          if (msg.type === "item.completed" && msg.item?.type === "agent_message" && msg.item.text) last = msg.item.text;
          else if (msg.type === "turn.failed" || msg.type === "error") failure = msg.error?.message ?? msg.message ?? "Codex failed";
        });
        p.on("error", err => (cleanup(), reject(err)));
        p.on("close", code => {
          cleanup();
          if (last.trim()) resolve({ text: last.trim(), model: m ?? "codex" });
          else reject(new Error(failure ?? `Codex exited ${code} with no output${stderr ? `: ${stderr.trim().slice(-400)}` : ""}`));
        });
        p.stdin.end(prompt);
      });
    },
  };
}
