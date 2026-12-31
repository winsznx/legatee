import { createTwoFilesPatch } from "diff";
import type { GuardrailEvent } from "../schemas/run";
import type { MigrationPatch, TextEdit } from "../schemas/replay";
import type { Finding } from "../schemas/scan";

export const diffBudget = { files: 20, lines: 400 } as const;

export type Files = Readonly<Record<string, string>>;

const boundary = "A-Za-z0-9_.\\-";
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const swapId = (text: string, from: string, to: string) =>
  text.replace(new RegExp(`(?<![${boundary}])${escape(from)}(?![A-Za-z0-9_\\-]|\\.[A-Za-z0-9])`, "g"), to);

export function idEdits(findings: readonly Finding[], files: Files, from: string, to: string): TextEdit[] {
  const seen = new Set<string>();
  return findings.flatMap(({ modelId, file, line }) => {
    if (modelId !== from || seen.has(`${file}:${line}`)) return [];
    seen.add(`${file}:${line}`);
    const before = files[file]?.split("\n")[line - 1];
    if (!before) return [];
    return [{ file, before, after: swapId(before, from, to), reason: `${file}:${line}` }];
  });
}

const refused = (rule: GuardrailEvent["rule"], subject: string, reason: string): GuardrailEvent => ({ rule, subject, reason });

export function applyPatch(files: Files, patch: MigrationPatch, from: string, to: string): { files: Record<string, string>; refusals: GuardrailEvent[] } {
  const next = { ...files };
  const refusals: GuardrailEvent[] = [];
  const inventory = new Set(Object.keys(files));
  for (const file of new Set(patch.ids.map((edit) => edit.file))) {
    const text = next[file];
    if (text === undefined) refusals.push(outside(file));
    else next[file] = swapId(text, from, to);
  }
  for (const edit of [...patch.parameters, ...patch.prompts]) {
    const text = next[edit.file];
    if (!inventory.has(edit.file) || text === undefined) refusals.push(outside(edit.file));
    else if (text.split(edit.before).length !== 2) {
      refusals.push(refused("inventory_only", edit.file, "Refused an edit whose original text isn't in the file exactly once."));
    } else next[edit.file] = text.replace(edit.before, () => edit.after);
  }
  return { files: next, refusals };
}

const outside = (file: string) => refused("inventory_only", file, `Refused to edit \`${file}\`: not a file in the inventory.`);

export function diffOf(before: Files, after: Files): string {
  return Object.keys(after)
    .filter((file) => before[file] !== after[file])
    .sort()
    .map((file) =>
      createTwoFilesPatch(`a/${file}`, `b/${file}`, before[file] ?? "", after[file] ?? "", undefined, undefined, { context: 3 })
        .split("\n")
        .slice(1)
        .join("\n"),
    )
    .join("");
}

export function overBudget(diff: string): string | null {
  const files = diff.match(/^\+\+\+ /gm)?.length ?? 0;
  const lines = diff.match(/^[+-](?![+-]{2} )/gm)?.length ?? 0;
  if (files > diffBudget.files) return `The patch touches ${files} files. The budget is ${diffBudget.files}.`;
  if (lines > diffBudget.lines) return `The patch changes ${lines} lines. The budget is ${diffBudget.lines}.`;
  return null;
}
