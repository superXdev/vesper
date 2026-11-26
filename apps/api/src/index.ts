import "@vesper/db/env";
import { serve } from "@hono/node-server";
import { closeDb } from "@vesper/db";
import { app } from "./app.js";
import { closeQueue } from "./queue.js";

const port = Number(process.env.PORT ?? 3000);
// No authentication yet (single-workspace MVP), so bind to loopback unless HOST says otherwise.
const hostname = process.env.HOST ?? "127.0.0.1";

const server = serve({ fetch: app.fetch, port, hostname }, info => {
  console.log(`API listening on http://${hostname}:${info.port}`);
});

async function shutdown() {
  server.close();
  await closeQueue();
  await closeDb();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

export type { AppType } from "./app.js";
