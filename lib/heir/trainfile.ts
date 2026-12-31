import type { RowOrigin, TrainingFileReport, TrainingRow } from "../schemas/heir";
import { nearDuplicate, normalise, overlap, words } from "./rows";

export interface Candidate {
  input: string;
  answer: string;
  origin: RowOrigin;
}

export function buildTrainingFile(
  candidates: readonly Candidate[],
  heldOutInputs: readonly string[],
  render: (input: string) => string,
): { rows: TrainingRow[]; report: TrainingFileReport } {
  const heldOut = heldOutInputs.map(words);
  const seen = new Set<string>();
  const rows: TrainingRow[] = [];
  const dropped = { duplicate: 0, empty: 0, leaked: 0 };
  const origins = { original: 0, distilled: 0, augmented: 0 };

  for (const { input, answer, origin } of candidates) {
    const key = normalise(input);
    if (!key || !answer.trim()) dropped.empty += 1;
    else if (seen.has(key)) dropped.duplicate += 1;
    else if (heldOut.some((held) => overlap(held, words(input)) >= nearDuplicate)) dropped.leaked += 1;
    else {
      seen.add(key);
      origins[origin] += 1;
      rows.push({ prompt: render(input), completion: answer.trim(), origin });
    }
  }
  return { rows, report: { read: candidates.length, kept: rows.length, dropped, origins } };
}
