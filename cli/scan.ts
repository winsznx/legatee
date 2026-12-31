import { basename, resolve } from "node:path";
import { longDate } from "../lib/format";
import { buildInventory, countByStatus } from "../lib/scan/inventory";
import { firstToGo } from "../lib/scan/first-to-go";
import { inspect } from "../lib/scan/inspect";
import { LocalSource } from "../lib/scan/source";
import { readSchedule, ScheduleFetchError } from "../lib/schedule/sources";
import { ScheduleShapeError } from "../lib/schedule/markdown";
import { Provider } from "../lib/schemas/status";
import { readArgs, required } from "./args";
import { scan as copy, statusWord } from "./copy";
import { Exit } from "./exit";

export async function scan(args: string[]): Promise<Exit> {
  const { positionals, values } = readArgs(args, { json: { type: "boolean" } });
  const root = resolve(required(positionals[0], "<path>"));
  const source = new LocalSource(root);
  const reads = await Promise.allSettled(Provider.options.map(readSchedule));
  const failed = reads.find((read) => read.status === "rejected");
  if (failed) {
    const { reason } = failed;
    if (!(reason instanceof ScheduleFetchError || reason instanceof ScheduleShapeError || reason instanceof TypeError)) throw reason;
    process.stderr.write(`${copy.scheduleUnreachable(reason.message)}\n`);
    return Exit.unchecked;
  }
  const inventory = buildInventory(
    basename(root),
    await inspect(source, { untracked: !source.tracked }),
    reads.flatMap((read) => (read.status === "fulfilled" ? [{ snapshot: read.value.snapshot, problem: null }] : [])),
    new Map(),
  );
  const { findings, filesRead } = inventory;
  if (values.json) process.stdout.write(`${JSON.stringify(inventory, null, 2)}\n`);
  else {
    const width = Math.max(0, ...findings.map((finding) => finding.modelId.length));
    for (const { modelId, status, date, replacements, file, line, call } of findings) {
      process.stdout.write(
        `${modelId.padEnd(width)}  ${statusWord(status, date).padEnd(20)}  ${file}:${line}  ${call}${replacements[0] ? `  -> ${replacements[0]}` : ""}\n`,
      );
    }
    const counts = countByStatus(findings);
    const first = firstToGo(findings);
    process.stdout.write(
      `${
        findings.length === 0
          ? copy.none(filesRead)
          : first
            ? copy.summary(findings.length, counts.dying + counts.no_successor, longDate(first.date), first.modelId, `${first.file}:${first.line}`)
            : copy.nothingDying(findings.length, counts.retired, counts.rerouted)
      }\n`,
    );
  }
  return findings.some(({ status }) => ["dying", "retired", "rerouted", "no_successor"].includes(status))
    ? Exit.attention
    : Exit.clean;
}
