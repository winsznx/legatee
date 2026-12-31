import { createWriteStream, readFileSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { AdaptionTrainer } from "../lib/heir/trainer/adaption";
import type { TrainerRun } from "../lib/schemas/heir";

process.loadEnvFile(".env");
const log = "data/raw/gate/08-train.json";
const { run } = z.looseObject({ run: z.object({ runId: z.string() }) }).parse(JSON.parse(readFileSync(log, "utf8")));
const trainer = new AdaptionTrainer(process.env.ADAPTION_API_KEY ?? "");
const timeline: { at: string; status: string; iterations: number }[] = [];
let latest: TrainerRun | null = null;
while (!latest || latest.status === "pending" || latest.status === "running") {
  try {
    latest = await trainer.status(run.runId);
    const last = timeline.at(-1);
    if (last?.status !== latest.status || last.iterations !== latest.iterations) {
      timeline.push({ at: new Date().toISOString(), status: latest.status, iterations: latest.iterations });
      writeFileSync("data/raw/gate/08-timeline.json", JSON.stringify({ latest, timeline }, null, 2));
    }
  } catch (error) {
    process.stderr.write(`${new Date().toISOString()} ${String(error)}\n`);
  }
  await new Promise((resolve) => setTimeout(resolve, 30_000));
}
process.stdout.write(`${JSON.stringify({ latest, timeline, credits: await trainer.credits() }, null, 1)}\n`);
if (latest.downloadable) {
  await pipeline(Readable.fromWeb(await trainer.download(run.runId)), createWriteStream("data/raw/heir/checkpoint.tar.zst"));
  process.stdout.write("downloaded\n");
}
