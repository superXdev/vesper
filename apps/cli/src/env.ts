// Load the repo-root .env when present. Values already in the environment win.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(file)) {
  try {
    process.loadEnvFile(file);
  } catch {
    // ignore a malformed .env
  }
}
