import type { ScheduleEntry } from "@/lib/schemas/schedule";
import type { StatusKind } from "@/lib/schemas/status";

export interface Classification {
  status: StatusKind;
  date: string | null;
  entry: ScheduleEntry | null;
  fineTuneBase: string | null;
}

export function fineTuneBase(modelId: string): string | null {
  return modelId.startsWith("ft:") ? (modelId.split(":")[1] ?? null) : null;
}

function statusOf(entry: ScheduleEntry, today: string): StatusKind {
  if (entry.reroute && (!entry.reroute.since || entry.reroute.since <= today)) return "rerouted";
  if (entry.state === "retired" || (entry.shutdownDate && entry.shutdownDate <= today)) return "retired";
  return entry.shutdownDate ? "dying" : "fine";
}

export function classify(modelId: string, entries: ReadonlyMap<string, ScheduleEntry>, today: string): Classification {
  const base = fineTuneBase(modelId);
  const entry = entries.get(base ?? modelId) ?? null;
  if (!entry) return { status: "unknown", date: null, entry, fineTuneBase: base };
  const status = statusOf(entry, today);
  const doomed = status === "dying" || status === "retired";
  return {
    status: base && doomed ? "no_successor" : status,
    date: status === "rerouted" ? (entry.reroute?.since ?? null) : entry.shutdownDate,
    entry,
    fineTuneBase: base,
  };
}
