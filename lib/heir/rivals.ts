import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseJsonl } from "../jsonl";
import { TestamentRow } from "../schemas/heir";
import { sameAnswer } from "./parity";
import { standin } from "./standin";

export interface Rival {
  model: string;
  total: number;
  matched: number;
  right: number;
}

const folder = join(process.cwd(), standin.directory);
const read = async (name: string) => parseJsonl(await readFile(join(folder, name), "utf8"), TestamentRow);

async function countAgainst(testament: readonly TestamentRow[], name: string): Promise<Rival> {
  const answers = await read(name);
  const old = new Map(testament.map((row) => [row.row, row.answer]));
  return {
    model: answers[0]?.answeredBy ?? "",
    total: answers.length,
    matched: answers.filter(({ row, answer }) => sameAnswer(answer, old.get(row) ?? "")).length,
    right: answers.filter(({ answer, label }) => sameAnswer(answer, label ?? "")).length,
  };
}

export async function standInRivals(testament: readonly TestamentRow[]) {
  const [successor, again] = await Promise.all([countAgainst(testament, "successor.jsonl"), countAgainst(testament, "old-model-again.jsonl")]);
  return { successor, again };
}
