import { cache } from "react";
import { parseJsonl } from "../jsonl";
import { heirFiles } from "../pipeline/heir";
import { TrainingRow, type HeirRecord } from "../schemas/heir";
import { hasBlob, readPrivate } from "../store/files";

export const trainingRows = cache(async ({ slug, heirPrefix }: Pick<HeirRecord, "slug" | "heirPrefix">) => {
  if (!hasBlob()) return [];
  const text = await readPrivate(heirFiles(slug).training);
  const rows = text ? parseJsonl(text, TrainingRow) : [];
  return rows.map(({ prompt, completion, origin }) => ({ input: prompt.slice(prompt.startsWith(heirPrefix) ? heirPrefix.length : 0), answer: completion, origin }));
});
