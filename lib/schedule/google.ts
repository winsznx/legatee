import type { ScheduleEntry } from "@/lib/schemas/schedule";
import { isoDate, modelIds, ScheduleShapeError } from "./markdown";

const cellsOf = (html: string) =>
  [...html.matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map((match) => match[1]!.replace(/\s+/g, " ").trim());

function reroute(note: string): ScheduleEntry["reroute"] {
  const target = /\broutes?(?: API requests)? to (?:\[)?`([^`]+)`/.exec(note)?.[1];
  return target ? { target, since: isoDate(/effective [A-Z][a-z]+ \d{1,2}, \d{4}/i.exec(note)?.[0] ?? "") } : null;
}

export function parseGoogleDeprecations(page: string, today: string): ScheduleEntry[] {
  const entries = new Map<string, ScheduleEntry>();
  for (const table of page.matchAll(/<table>([\s\S]*?)<\/table>/g)) {
    const [head, ...rows] = [...table[1]!.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((match) => cellsOf(match[1]!));
    if (head?.[0] !== "Model" && head?.[0] !== "Agent") continue;
    if (head[2] !== "Shutdown date" || head[3] !== "Recommended replacement") {
      throw new ScheduleShapeError("Google's model table lost a column");
    }
    for (const [model = "", , shutdown = "", replacement = ""] of rows) {
      const [modelId] = modelIds(model);
      if (!modelId) throw new ScheduleShapeError(`Google row without a model ID: ${model}`);
      const shutdownDate = isoDate(shutdown);
      if (!shutdownDate && !/^(No shutdown date announced|N\/A)$/.test(shutdown)) {
        throw new ScheduleShapeError(`Google row with an unreadable date: ${modelId}`);
      }
      if (entries.has(modelId)) continue;
      const route = reroute(replacement);
      const [beforeNote = ""] = replacement.split(" (");
      entries.set(modelId, {
        provider: "google",
        modelId,
        state: shutdownDate ? (shutdownDate <= today ? "retired" : "deprecated") : route ? "deprecated" : "active",
        shutdownDate,
        noticeDate: null,
        replacements: route ? [route.target] : modelIds(beforeNote),
        reroute: route,
      });
    }
  }
  if (entries.size === 0) throw new ScheduleShapeError("Google's model tables are missing");
  return [...entries.values()];
}
