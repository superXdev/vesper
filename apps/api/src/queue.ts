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

const eventChannel = (runId: string) => `vesper:run:${runId}`;
const cancelChannel = (runId: string) => `vesper:cancel:${runId}`;

let pub: Redis | undefined;
const publisher = () => (pub ??= new Redis(url!));

export async function publish(runId: string, event: RunEvent): Promise<void> {
  await publisher().publish(eventChannel(runId), JSON.stringify(event));
}

export async function publishCancel(runId: string): Promise<void> {
  await publisher().publish(cancelChannel(runId), "1");
}

// ---- Subscriptions ------------------------------------------------------------------------
// One Redis subscriber connection per process, shared by every listener. Redis is only told to
// (un)subscribe when the first listener of a channel arrives or the last one leaves.

let sub: Redis | undefined;
const listeners = new Map<string, Set<(message: string) => void>>();

function subscriber(): Redis {
  if (!sub) {
    sub = new Redis(url!);
    sub.on("message", (channel: string, message: string) => {
      for (const fn of listeners.get(channel) ?? []) fn(message);
    });
  }
  return sub;
}

async function listen(channel: string, fn: (message: string) => void): Promise<() => Promise<void>> {
  let set = listeners.get(channel);
  if (!set) {
    set = new Set();
    listeners.set(channel, set);
    set.add(fn);
    await subscriber().subscribe(channel);
  } else set.add(fn);
  let done = false;
  return async () => {
    if (done) return;
    done = true;
    set.delete(fn);
    if (!set.size && listeners.get(channel) === set) {
      listeners.delete(channel);
      await sub?.unsubscribe(channel).catch(() => {});
    }
  };
}

/** Subscribe to one run's events. Returns an unsubscribe function. */
export function subscribe(runId: string, onEvent: (e: RunEvent) => void): Promise<() => Promise<void>> {
  return listen(eventChannel(runId), msg => {
    try {
      onEvent(JSON.parse(msg) as RunEvent);
    } catch {
      // ignore malformed messages
    }
  });
}

/** Call onCancel when the API publishes a cancel for this run. Returns an unsubscribe function. */
export function onCancel(runId: string, onCancel: () => void): Promise<() => Promise<void>> {
  return listen(cancelChannel(runId), () => onCancel());
}

export async function closeQueue(): Promise<void> {
  await queue?.close();
  queue = undefined;
  await pub?.quit().catch(() => {});
  pub = undefined;
  await sub?.quit().catch(() => {});
  sub = undefined;
  listeners.clear();
}
