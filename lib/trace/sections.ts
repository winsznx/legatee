import type { RunDocument, TraceEvent } from "../schemas/run";

type Of<K extends TraceEvent["kind"]> = Extract<TraceEvent, { kind: K }>;
const only = <K extends TraceEvent["kind"]>(events: readonly TraceEvent[], kind: K) =>
  events.filter((event): event is Of<K> => event.kind === kind);

export function runSections({ events }: RunDocument) {
  const records: Record<string, unknown[]> = {};
  for (const event of only(events, "record")) (records[event.type] ??= []).push(event.data);
  return {
    routing: only(events, "route").map(({ at, data }) => ({ at, ...data })),
    records,
    memory: only(events, "memory").map(({ at, data }) => ({ at, ...data })),
    tools: only(events, "tool").map(({ at, data }) => ({ at, ...data })),
    guardrails: only(events, "guardrail").map(({ at, data }) => ({ at, ...data })),
  };
}
export type RunSections = ReturnType<typeof runSections>;
