import type { ParityRow, TestamentRow } from "../schemas/heir";
import type { ProviderReply } from "../schemas/replay";
import { isLabel } from "../replay/checks";

const normal = (text: string) => text.trim().toLowerCase();

export const sameAnswer = (a: string, b: string) => normal(a) === normal(b);

export function compareRow(testament: Pick<TestamentRow, "row" | "input" | "answer" | "label">, reply: ProviderReply): ParityRow {
  const heir = reply.text.trim();
  const failedCheck = reply.error
    ? "answered"
    : sameAnswer(heir, testament.answer)
      ? null
      : isLabel(testament.answer)
        ? "label"
        : "meaning";
  return {
    row: testament.row,
    input: testament.input,
    old: testament.answer,
    heir: reply.error ? "" : heir,
    label: testament.label,
    matched: failedCheck === null,
    failedCheck,
    latencyMs: reply.latencyMs,
    answeredAt: reply.at,
  };
}

export interface ParityCounts {
  total: number;
  matched: number;
  oldRight: number | null;
  heirRight: number | null;
}

export function countParity(rows: readonly ParityRow[]): ParityCounts {
  const labelled = rows.length > 0 && rows.every((row) => row.label !== undefined);
  const right = (pick: "old" | "heir") => rows.filter((row) => sameAnswer(row[pick], row.label ?? "")).length;
  return {
    total: rows.length,
    matched: rows.filter((row) => row.matched).length,
    oldRight: labelled ? right("old") : null,
    heirRight: labelled ? right("heir") : null,
  };
}

export const missesOf = (rows: readonly ParityRow[]) => rows.filter((row) => !row.matched);

export function percentile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] ?? 0;
}
