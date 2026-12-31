import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { runCapUsd } from "../guard/spend";
import { newId } from "../ids";
import { parseJsonl } from "../jsonl";
import type { HeirRequest } from "../pipeline/heir";
import { attempts, readRun } from "../store/queries";
import { HeldOutRow, TestamentRow, TrainerRun } from "../schemas/heir";
import { heirPrompt, standin } from "./standin";
import { startHeir } from "./start";

const read = (name: string) => readFile(join(process.cwd(), "data", "heir", "banking77", name), "utf8");
const byRow = (a: TestamentRow, b: TestamentRow) => a.row - b.row;

async function finishedTraining(): Promise<HeirRequest["attachTo"]> {
  for (const { id } of await attempts("heir", standin.slug)) {
    for (const event of (await readRun(id))?.events ?? []) {
      const run = event.kind === "record" && event.type === "HeirRun" ? TrainerRun.safeParse(event.data).data : null;
      if (run?.status === "succeeded" && run.downloadable && run.datasetId) return { runId: run.runId, datasetId: run.datasetId };
    }
  }
  return null;
}

export async function startStandIn(): Promise<string> {
  const [heldOutText, testament, answers, systemPrompt] = await Promise.all([
    read("heldout.jsonl"),
    read("testament.jsonl"),
    read("train-answers.jsonl"),
    read("system-prompt.txt"),
  ]);
  const [heldOut, attachTo] = [parseJsonl(heldOutText, HeldOutRow), await finishedTraining()];
  const { runId } = await startHeir({
    record: {
      slug: standin.slug,
      name: "Banking77",
      standIn: true,
      oldModel: standin.oldModel,
      shutdown: "2027-01-14",
      heirPrefix: heirPrompt(""),
      samples: [3, 41, 120].flatMap((index) => heldOut[index]?.input ?? []),
    },
    request: { runId: newId(), systemPrompt, baseModel: standin.baseModel, maxIterations: 1, augmentRows: 0, capUsd: runCapUsd(), attachTo },
    heldOut,
    candidates: parseJsonl(answers, TestamentRow)
      .sort(byRow)
      .map(({ input, answer }) => ({ input, answer, origin: "distilled" })),
    testament: parseJsonl(testament, TestamentRow).sort(byRow),
  });
  return runId;
}
