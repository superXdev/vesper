import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export default function setup() {
  const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://vesper:vesper@127.0.0.1:5433/vesper_test" };
  execFileSync("pnpm", ["--filter", "@vesper/db", "db:migrate"], { cwd: fileURLToPath(new URL("../../..", import.meta.url)), env, stdio: "inherit" });
}
