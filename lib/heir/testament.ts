import { createHash } from "node:crypto";
import type { HeldOutRow, TestamentRow } from "../schemas/heir";
import type { ProviderReply } from "../schemas/replay";

export type Ask = (input: string) => Promise<ProviderReply>;

export type RecordingEnd =
  | { kind: "done" }
  | { kind: "gone"; status: number }
  | { kind: "limited"; seconds: number; row: number }
  | { kind: "refused"; status: number; message: string; row: number }
  | { kind: "capped"; row: number };

interface Recording {
  rows: HeldOutRow[];
  recorded: ReadonlySet<number>;
  ask: Ask;
  save: (row: TestamentRow) => void;
  withinCap: () => boolean;
  concurrency: number;
  wait?: (seconds: number) => Promise<void>;
}

const sleep = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));

export function testamentHash(row: Omit<TestamentRow, "sha256">): string {
  const { input, answer, requested, answeredBy, recordedAt } = row;
  return createHash("sha256").update(JSON.stringify([input, answer, requested, answeredBy, recordedAt])).digest("hex");
}

export async function recordTestament({
  rows,
  recorded,
  ask,
  save,
  withinCap,
  concurrency,
  wait = sleep,
}: Recording): Promise<RecordingEnd> {
  const queue = rows.map((row, index) => ({ ...row, number: index + 1 })).filter((row) => !recorded.has(row.number));
  let end: RecordingEnd | null = null;
  let pause: Promise<void> | null = null;
  const stop = (reason: RecordingEnd) => {
    end ??= reason;
  };

  async function worker() {
    for (let next = queue.shift(); next && !end; next = queue.shift()) {
      if (!withinCap()) return stop({ kind: "capped", row: next.number });
      if (pause) await pause;
      let reply = await ask(next.input);
      if (reply.status === 429) {
        const seconds = reply.retryAfterSeconds ?? 20;
        pause ??= wait(seconds);
        await pause;
        reply = await ask(next.input);
        if (reply.status === 429) return stop({ kind: "limited", seconds, row: next.number });
      }
      if (reply.status === 404 || reply.status === 410) return stop({ kind: "gone", status: reply.status });
      if (reply.error || !reply.answeredBy || !reply.usage) {
        return stop({ kind: "refused", status: reply.status, message: reply.error?.message ?? "", row: next.number });
      }
      const row = {
        row: next.number,
        input: next.input,
        answer: reply.text.trim(),
        label: next.label,
        requested: reply.requested,
        answeredBy: reply.answeredBy,
        requestId: reply.requestId,
        recordedAt: reply.at,
        latencyMs: reply.latencyMs,
        usage: reply.usage,
      };
      save({ ...row, sha256: testamentHash(row) });
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  return end ?? { kind: "done" };
}
