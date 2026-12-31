import { Budget } from "@/lib/guard/spend";
import type { RunnerContext } from "@/lib/replay/run";
import type { ProviderReply, ReplayCase } from "@/lib/schemas/replay";
import type { GuardrailEvent, TraceEvent } from "@/lib/schemas/run";
import { Trace } from "@/lib/trace/record";

export const at = "2026-12-31T09:00:00.000Z";

export const reply = (text: string, rest: Partial<ProviderReply> = {}): ProviderReply => ({
  provider: "openai",
  requested: "gpt-6-luna",
  answeredBy: "gpt-6-luna",
  status: 200,
  requestId: "req_test",
  text,
  toolCalls: [],
  refusal: false,
  usage: { input: 10, cached: 0, output: 5 },
  latencyMs: 12,
  at,
  retryAfterSeconds: null,
  error: null,
  ...rest,
});

export const rejected = (status: number, message: string, param: string | null = null) =>
  reply("", { status, answeredBy: null, usage: null, error: { type: "invalid_request_error", message, param } });

export const replayCase = (rest: Partial<ReplayCase> = {}): ReplayCase => ({
  id: "case-01",
  template: 0,
  values: {},
  origin: "repo",
  source: { file: "src/ask.py", line: 3 },
  inputSource: null,
  api: "chat",
  messages: [{ role: "user", content: "Name the colour of the sky." }],
  tools: [],
  responseFormat: null,
  params: {},
  checks: ["answered", "format", "label", "refusal", "length"],
  hash: "hash-01",
  ...rest,
});

export function memoryTrace() {
  const events: TraceEvent[] = [];
  const trace = new Trace("test-run", { save: async (saved) => void events.push(...saved), cost: async () => undefined });
  const guardrails = async (): Promise<GuardrailEvent[]> => {
    await trace.flush();
    return events.flatMap((event) => (event.kind === "guardrail" ? [event.data] : []));
  };
  return { trace, events, guardrails };
}

export const runner = (trace: Trace, rest: Partial<RunnerContext> = {}): RunnerContext => ({
  pair: { provider: "openai", from: "gpt-4.1-mini", to: "gpt-6-luna" },
  keys: { openai: "test-key" },
  trace,
  budget: Budget.fixed(1),
  rejected: new Map(),
  withoutSearch: false,
  ...rest,
});
