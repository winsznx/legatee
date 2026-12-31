import { createHash } from "node:crypto";
import type { GuardrailEvent, MemoryEvent, RecordType, RouteDecision, ToolName, TraceEvent } from "../schemas/run";
import { redact, redactDeep } from "../guard/redact";
import type { Payer } from "../guard/spend";
import { addCost, addEvents } from "../store/queries";

const previewLength = 240;

interface ToolDetails<T> {
  preview?: (output: T) => string;
  requestId?: (output: T) => string | null;
  costUsd?: (output: T) => number | null;
  payer?: Payer;
  failed?: (output: T) => boolean;
}

export interface Sink {
  save(events: TraceEvent[]): Promise<void>;
  cost(usd: number, payer: Payer): Promise<unknown>;
}

export const storeSink = (runId: string): Sink => ({
  save: (events) => addEvents(runId, events),
  cost: (usd, payer) => addCost(runId, usd, payer),
});

export class Trace {
  private pending: TraceEvent[] = [];

  constructor(
    readonly runId: string,
    private readonly sink: Sink = storeSink(runId),
  ) {}

  private add(event: TraceEvent): void {
    this.pending.push(event);
  }

  private now = () => new Date().toISOString();

  route(decision: Omit<RouteDecision, "message" | "durationMs"> & Partial<RouteDecision>): void {
    this.add({ kind: "route", at: this.now(), data: { message: null, durationMs: null, ...decision } });
  }

  record(type: RecordType, data: unknown): void {
    this.add({ kind: "record", at: this.now(), type, data: redactDeep(data) });
  }

  memory(event: MemoryEvent): void {
    this.add({ kind: "memory", at: this.now(), data: event });
  }

  guardrail(event: GuardrailEvent): void {
    this.add({ kind: "guardrail", at: this.now(), data: { ...event, reason: redact(event.reason) } });
  }

  async tool<T>(tool: ToolName, input: unknown, work: () => Promise<T>, details: ToolDetails<T> = {}): Promise<T> {
    const started = Date.now();
    const at = this.now();
    const finish = (output: string, rest: { status: "ok" | "error"; requestId: string | null; costUsd: number | null }) =>
      this.add({
        kind: "tool",
        at,
        data: {
          tool,
          input: redactDeep(input),
          outputHash: createHash("sha256").update(output).digest("hex"),
          outputBytes: Buffer.byteLength(output),
          preview: redact(output).slice(0, previewLength),
          durationMs: Date.now() - started,
          ...rest,
        },
      });
    try {
      const output = await work();
      const costUsd = details.costUsd?.(output) ?? null;
      finish(details.preview?.(output) ?? JSON.stringify(output) ?? "", {
        status: details.failed?.(output) ? "error" : "ok",
        requestId: details.requestId?.(output) ?? null,
        costUsd,
      });
      if (costUsd) await this.sink.cost(costUsd, details.payer ?? "legatee");
      return output;
    } catch (error) {
      finish(error instanceof Error ? error.message : String(error), { status: "error", requestId: null, costUsd: null });
      throw error;
    }
  }

  async flush(): Promise<void> {
    const events = this.pending;
    this.pending = [];
    await this.sink.save(events);
  }
}
