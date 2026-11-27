// BullMQ worker: runs queued research runs (see run-processor.ts).
import "@vesper/db/env";
import { closeDb } from "@vesper/db";
import { Worker } from "bullmq";
import { closeQueue, publish, QUEUE, redisConnection, type ResearchJob } from "./queue.js";
import { processRun } from "./run-processor.js";
import { setRunStatus } from "./runs.js";

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 2);

const worker = new Worker<ResearchJob>(
  QUEUE,
  async job => {
    const status = await processRun(job.data.runId);
    await publish(job.data.runId, { type: "done", status });
    return { status };
  },
  { connection: redisConnection(), concurrency: CONCURRENCY, lockDuration: 120_000 },
);

worker.on("failed", async (job, err) => {
  if (!job) return;
  console.error(`run ${job.data.runId} attempt ${job.attemptsMade} failed:`, err.message);
  // Out of retries: mark failed so the UI stops waiting. Earlier attempts' areas stay saved.
  if (job.attemptsMade >= (job.opts.attempts ?? 1)) {
    await setRunStatus(job.data.runId, "failed", { error: err.message.slice(0, 500), finishedAt: new Date() }).catch(() => {});
    await publish(job.data.runId, { type: "done", status: "failed" }).catch(() => {});
  }
});
worker.on("ready", () => console.log(`Worker ready (concurrency ${CONCURRENCY})`));

async function shutdown() {
  await worker.close();
  await closeQueue();
  await closeDb();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
