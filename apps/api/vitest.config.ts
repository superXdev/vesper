import { defineConfig } from "vitest/config";

// Integration tests run against a separate database and Redis db so they never touch dev data.
// Create it once: docker compose exec postgres psql -U vesper -d postgres -c 'CREATE DATABASE vesper_test'
export default defineConfig({
  test: {
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://vesper:vesper@127.0.0.1:5433/vesper_test",
      REDIS_URL: process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6380/15",
      AI_PROVIDER: "none",
      AI_MODEL: "",
    },
    globalSetup: ["./tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
