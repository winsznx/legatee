import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { heirPrompt, standin } from "../lib/heir/standin";
import { buildTrainingFile } from "../lib/heir/trainfile";
import { AdaptionTrainer } from "../lib/heir/trainer/adaption";
import { parseJsonl, toJsonl } from "../lib/jsonl";
import { HeldOutRow, TestamentRow } from "../lib/schemas/heir";

process.loadEnvFile(".env");
const log = "data/raw/gate/08-train.json";
const trainer = new AdaptionTrainer(process.env.ADAPTION_API_KEY ?? "");
const read = (name: string) => readFileSync(`${standin.directory}/${name}.jsonl`, "utf8");
const say = (value: unknown) => process.stdout.write(`${new Date().toISOString()} ${JSON.stringify(value)}\n`);

const answers = parseJsonl(read("train-answers"), TestamentRow).sort((a, b) => a.row - b.row);
const heldOut = parseJsonl(read("heldout"), HeldOutRow);
const { rows, report } = buildTrainingFile(
  answers.map(({ input, answer }) => ({ input, answer, origin: "distilled" })),
  heldOut.map((row) => row.input),
  heirPrompt,
);
writeFileSync(`${standin.directory}/train.jsonl`, toJsonl(rows));
writeFileSync(`${standin.directory}/train-report.json`, `${JSON.stringify(report, null, 2)}\n`);
say(report);

if (process.argv.includes("--launch") && !existsSync(log)) {
  const before = await trainer.credits();
  const datasetId = await trainer.upload("legatee-banking77-standin.jsonl", rows);
  say({ before, datasetId });
  while (!(await trainer.datasetReady(datasetId))) await new Promise((resolve) => setTimeout(resolve, 5000));
  const run = await trainer.launch({
    name: standin.slug,
    datasetId,
    baseModel: standin.baseModel,
    maxIterations: 1,
    idempotencyKey: `legatee-${standin.slug}-${datasetId}`,
  });
  writeFileSync(log, JSON.stringify({ before, datasetId, run }, null, 2));
  say({ run, after: await trainer.credits() });
}
