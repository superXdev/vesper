// Server-sent run progress: a snapshot of the run first, then live events until it finishes.
import { TERMINAL, type RunEvent } from "@vesper/core";
import type { Context } from "hono";
import { streamSSE } from "hono/streaming";
import { subscribe } from "./queue.js";
import { getRun, getRunRow } from "./runs.js";

const PING_MS = 15_000;

export async function streamRunEvents(c: Context, runId: string): Promise<Response> {
  const first = await getRun(runId);
  return streamSSE(c, async stream => {
    await stream.writeSSE({ event: "snapshot", data: JSON.stringify(first) });
    if (TERMINAL.includes(first.status)) return;
    let finished = false;
    const queue: RunEvent[] = [];
    let wake: (() => void) | undefined;
    const unsubscribe = await subscribe(runId, e => {
      queue.push(e);
      wake?.();
    });
    stream.onAbort(() => {
      finished = true;
      wake?.();
    });
    try {
      // Re-check after subscribing so a run that finished in between isn't missed.
      const again = await getRunRow(runId);
      if (again && TERMINAL.includes(again.status)) queue.push({ type: "done", status: again.status });
      while (!finished) {
        if (!queue.length) {
          await Promise.race([new Promise<void>(r => (wake = r)), stream.sleep(PING_MS)]);
          wake = undefined;
          if (!queue.length && !finished) await stream.writeSSE({ event: "ping", data: "" });
          continue;
        }
        const e = queue.shift()!;
        await stream.writeSSE({ event: e.type, data: JSON.stringify(e) });
        if (e.type === "done") finished = true;
      }
    } finally {
      await unsubscribe();
    }
  });
}
