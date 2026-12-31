import type { TraceEvent } from "./schemas/run";
import { countEvents, countRoutedModels, latestEvents, latestEventsPerName, readRun, rejectedParamsFor, sampleRecords, toolLatencies, writesMade } from "./store/queries";
import { savedRuns } from "./store/saved";
import { percentile } from "./heir/parity";

type From<T> = { value: T; replayedAt: string | null };

async function withSaved<T>(live: () => Promise<T>, empty: (value: T) => boolean, saved: (events: { runId: string; event: TraceEvent }[]) => T): Promise<From<T>> {
  const value = await live().catch(() => null);
  if (value !== null && !empty(value)) return { value, replayedAt: null };
  const documents = await savedRuns();
  const events = documents.flatMap(({ run, events: all }) => all.map((event) => ({ runId: run.id, event }))).sort((a, b) => b.event.at.localeCompare(a.event.at));
  return { value: saved(events), replayedAt: documents[0]?.run.startedAt ?? null };
}

const tally = <T extends string | null>(values: readonly T[]) => [...values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map<T, number>())];
const kindOf = <K extends TraceEvent["kind"]>(events: { runId: string; event: TraceEvent }[], kind: K) =>
  events.flatMap(({ runId, event }) => (event.kind === kind ? [{ runId, at: event.at, event: event as Extract<TraceEvent, { kind: K }> }] : []));

export const routingCounts = () =>
  withSaved(
    async () => ({ agents: await countEvents("route"), models: await countRoutedModels() }),
    ({ agents }) => agents.length === 0,
    (events) => {
      const steps = kindOf(events, "route").map(({ event }) => event.data);
      return {
        agents: tally(steps.map((step) => step.agent)).map(([name, count]) => ({ name: name as string, count })),
        models: tally(steps.map((step) => step.model)).map(([model, count]) => ({ model, count })),
      };
    },
  );

export const recordSamples = () =>
  withSaved(
    sampleRecords,
    (rows) => rows.length === 0,
    (events) => [...new Map(kindOf(events, "record").reverse().map(({ runId, event }) => [event.type, { type: event.type as string, runId, data: event.data }])).values()],
  );

export const memoryEvents = () =>
  withSaved(
    async () => ({ events: (await latestEvents("memory", 60)).flatMap(({ runId, event }) => (event.kind === "memory" ? [{ runId, at: event.at, ...event.data }] : [])), rules: await rejectedParamsFor() }),
    ({ events }) => events.length === 0,
    (all) => ({
      events: kindOf(all, "memory").map(({ runId, at, event }) => ({ runId, at, ...event.data })),
      rules: kindOf(all, "record").flatMap(({ event }) => (event.type === "RejectedParam" ? [event.data as Awaited<ReturnType<typeof rejectedParamsFor>>[number]] : [])),
    }),
  );

export const toolCalls = () =>
  withSaved(
    async () => ({ calls: (await latestEvents("tool", 100)).flatMap(({ runId, event }) => (event.kind === "tool" ? [{ runId, at: event.at, ...event.data }] : [])), latencies: await toolLatencies() }),
    ({ calls }) => calls.length === 0,
    (all) => {
      const calls = kindOf(all, "tool").map(({ runId, at, event }) => ({ runId, at, ...event.data }));
      const latencies = tally(calls.map((call) => call.tool)).map(([tool, count]) => {
        const mine = calls.filter((call) => call.tool === tool);
        const times = mine.map((call) => call.durationMs);
        return { tool: tool as string, calls: count, errors: mine.filter((call) => call.status === "error").length, p50: percentile(times, 0.5), p95: percentile(times, 0.95) };
      });
      return { calls: calls.slice(0, 100), latencies };
    },
  );

export const guardrailEvents = () =>
  withSaved(
    async () => ({
      writes: await writesMade(),
      counts: await countEvents("guardrail"),
      events: (await latestEventsPerName("guardrail", 5)).flatMap(({ runId, event }) => (event.kind === "guardrail" ? [{ runId, at: event.at, ...event.data }] : [])),
    }),
    ({ counts }) => counts.length === 0,
    (all) => {
      const events = kindOf(all, "guardrail").map(({ runId, at, event }) => ({ runId, at, ...event.data }));
      const calls = kindOf(all, "tool").map(({ event }) => event.data);
      const writes = {
        pushes: calls.filter(({ tool, input }) => tool === "github.branch" && !JSON.stringify(input).includes('"branch":"legatee/')).length,
        merges: calls.filter(({ tool }) => tool.includes("merge")).length,
        executed: calls.filter(({ tool }) => tool.startsWith("repo.") && tool !== "repo.clone" && tool !== "repo.read").length,
      };
      return { writes, counts: tally(events.map((event) => event.rule)).map(([name, count]) => ({ name: name as string, count })), events };
    },
  );

export async function latestOf(): Promise<{ type: string; runId: string; data: unknown }[]> {
  const kinds = [
    ["route", "RouteDecision"],
    ["tool", "ToolCall"],
    ["guardrail", "GuardrailEvent"],
  ] as const;
  const found = await Promise.all(kinds.map(async ([kind, type]) => (await latestEvents(kind, 1).catch(() => [])).map(({ runId, event }) => ({ type: type as string, runId, data: event.data }))));
  const [last] = found.flat();
  const run = last ? await readRun(last.runId).catch(() => null) : null;
  return [...found.flat(), ...(run ? [{ type: "Run", runId: run.run.id, data: { ...run.run, summary: { kind: run.run.summary.kind } } }] : [])];
}
