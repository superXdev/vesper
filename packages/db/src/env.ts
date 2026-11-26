// Load the repo-root .env once. Values already in process.env win.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(file)) {
  try {
    process.loadEnvFile(file);
  } catch {
    // malformed .env: fall back to the process environment
  }
}
