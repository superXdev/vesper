import { Queue } from "bullmq";
import { Redis } from "ioredis";
import type { RunEvent } from "@vesper/core";

const url = process.env.REDIS_URL;
if (!url) throw new Error("REDIS_URL is not set. Copy .env.example to .env at the repo root.");

export const QUEUE = "research";

/** BullMQ needs maxRetriesPerRequest: null on worker connections. */
export const redisConnection = () => new Redis(url, { maxRetriesPerRequest: null });

export interface ResearchJob {
  runId: string;
}

let queue: Queue<ResearchJob> | undefined;
export function researchQueue(): Queue<ResearchJob> {
  queue ??= new Queue<ResearchJob>(QUEUE, {
    connection: redisConnection(),
    defaultJobOptions: {
      // Retries resume from the areas already saved, so a crash never repeats finished work.
      attempts: 3,
      backoff: { type: "exponential", delay: 10_000 },
      removeOnComplete: { age: 7 * 86_400, count: 1000 },
      removeOnFail: { age: 30 * 86_400 },
    },
  });
  return queue;
}

export async function enqueueRun(runId: string): Promise<void> {
  // jobId = runId: enqueueing the same run twice is a no-op.
  await researchQueue().add("run", { runId }, { jobId: runId });
}

let pub: Redis | undefined;
const channel = (runId: string) => `vesper:run:${runId}`;
export const cancelChannel = (runId: string) => `vesper:cancel:${runId}`;

export async function publish(runId: string, event: RunEvent): Promise<void> {
  pub ??= new Redis(url!);
  await pub.publish(channel(runId), JSON.stringify(event));
}

export async function publishCancel(runId: string): Promise<void> {
  pub ??= new Redis(url!);
  await pub.publish(cancelChannel(runId), "1");
}

/** Subscribe to one run's events. Returns an unsubscribe function. */
export async function subscribe(runId: string, onEvent: (e: RunEvent) => void): Promise<() => Promise<void>> {
  const sub = new Redis(url!);
  await sub.subscribe(channel(runId));
  sub.on("message", (_c, msg) => {
    try {
      onEvent(JSON.parse(msg) as RunEvent);
    } catch {
      // ignore malformed messages
    }
  });
  return async () => {
    await sub.quit().catch(() => sub.disconnect());
  };
}

export async function closeQueue(): Promise<void> {
  await queue?.close();
  await pub?.quit().catch(() => {});
}
