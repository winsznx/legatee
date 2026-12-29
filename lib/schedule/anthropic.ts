import type { ScheduleEntry } from "@/lib/schemas/schedule";
import { column, isoDate, markdownTables, modelIds, ScheduleShapeError } from "./markdown";

const states = new Map<string, ScheduleEntry["state"]>([
  ["Active", "active"],
  ["Legacy", "active"],
  ["Deprecated", "deprecated"],
  ["Retired", "retired"],
]);

export function parseAnthropicDeprecations(page: string, today: string): ScheduleEntry[] {
  const tables = markdownTables(page);
  const entries = new Map<string, ScheduleEntry>();

  const status = tables.find((table) => column(table, /^API model name$/i) >= 0);
  if (!status) throw new ScheduleShapeError("Anthropic's status table is missing");
  for (const [modelId, stateWord, deprecated, retirement] of status.rows) {
    const state = states.get(stateWord ?? "");
    if (!modelId || !state) throw new ScheduleShapeError(`Anthropic row with an unknown state: ${modelId}`);
    entries.set(modelId, {
      provider: "anthropic",
      modelId,
      state,
      shutdownDate: /not sooner than/i.test(retirement ?? "") ? null : isoDate(retirement ?? ""),
      noticeDate: isoDate(deprecated ?? ""),
      replacements: [],
      reroute: null,
    });
  }

  for (const table of tables) {
    if (column(table, /^Deprecated model$/i) !== 1) continue;
    for (const [date, model, replacement] of table.rows) {
      const shutdownDate = isoDate(date ?? "");
      if (!shutdownDate) throw new ScheduleShapeError(`Anthropic history row without a date: ${model}`);
      for (const modelId of modelIds(model ?? "")) {
        entries.set(modelId, {
          provider: "anthropic",
          modelId,
          state: entries.get(modelId)?.state ?? (shutdownDate <= today ? "retired" : "deprecated"),
          shutdownDate,
          noticeDate: entries.get(modelId)?.noticeDate ?? null,
          replacements: modelIds(replacement ?? ""),
          reroute: null,
        });
      }
    }
  }

  for (const match of page.matchAll(/This retirement includes `([^`]+)`, the same model/g)) {
    const alias = match[1]!;
    const dated = [...entries.values()].find((entry) => entry.modelId.replace(/-\d{8}$/, "") === alias);
    if (!dated) throw new ScheduleShapeError(`Anthropic alias without a dated model: ${alias}`);
    entries.set(alias, { ...dated, modelId: alias });
  }
  return [...entries.values()];
}
