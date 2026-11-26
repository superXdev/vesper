import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile(new URL("../../.env", import.meta.url).pathname);
} catch {
  // .env is optional when DATABASE_URL is already set
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://vesper:vesper@127.0.0.1:5433/vesper" },
});
