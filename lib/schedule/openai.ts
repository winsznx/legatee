import type { ScheduleEntry } from "@/lib/schemas/schedule";
import { column, isoDate, markdownTables, modelIds, ScheduleShapeError } from "./markdown";

const anchors = /<a id="[^"]*"><\/a>/g;

export function parseOpenAiDeprecations(page: string, today: string): ScheduleEntry[] {
  const entries = new Map<string, ScheduleEntry>();
  let upcomingTables = 0;
  for (const table of markdownTables(page)) {
    const affected = column(table, /^Affected model/i);
    const shutdown = column(table, /^Shutdown date$/i);
    const replacement = column(table, /replacement$/i);
    const notice = column(table, /^Notice date$/i);
    if (affected < 0) continue;
    if ([shutdown, replacement, notice].includes(-1)) {
      throw new ScheduleShapeError("OpenAI's model table lost a column");
    }
    if (column(table, /^Status$/i) >= 0) upcomingTables += 1;
    for (const row of table.rows) {
      const model = (row[affected] ?? "").replace(anchors, "").trim();
      if (!model.startsWith("`") || model.startsWith("`/")) continue;
      const shutdownDate = isoDate(row[shutdown] ?? "");
      if (!shutdownDate) throw new ScheduleShapeError(`OpenAI row without a shutdown date: ${model}`);
      for (const modelId of modelIds(model)) {
        if (entries.has(modelId)) continue;
        entries.set(modelId, {
          provider: "openai",
          modelId,
          state: shutdownDate <= today ? "retired" : "deprecated",
          shutdownDate,
          noticeDate: isoDate(row[notice] ?? ""),
          replacements: modelIds(row[replacement] ?? ""),
          reroute: null,
        });
      }
    }
  }
  if (upcomingTables === 0) throw new ScheduleShapeError("OpenAI's upcoming table is missing");
  return [...entries.values()];
}

export function parseOpenAiCatalog(page: string, scheduled: ScheduleEntry[]): ScheduleEntry[] {
  const known = new Set(scheduled.map((entry) => entry.modelId));
  const listed = [...page.matchAll(/\/api\/docs\/models\/([a-z0-9][a-z0-9.\-]*?)\.md\b/gi)].map((match) => match[1]!);
  const active = [...new Set(listed)].filter((id) => !["all", "compare"].includes(id));
  if (active.length === 0) throw new ScheduleShapeError("OpenAI's model catalog is empty");
  return active
    .filter((id) => !known.has(id))
    .map((modelId) => ({
      provider: "openai",
      modelId,
      state: "active",
      shutdownDate: null,
      noticeDate: null,
      replacements: [],
      reroute: null,
    }));
}
