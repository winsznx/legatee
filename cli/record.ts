import { readArgs, required } from "./args";
import { usage } from "./copy";
import { Exit } from "./exit";

export async function record(args: string[]): Promise<Exit> {
  const { values } = readArgs(args, {
    model: { type: "string" },
    in: { type: "string" },
    out: { type: "string" },
    json: { type: "boolean" },
  });
  required(values.model, "--model");
  required(values.in, "--in");
  required(values.out, "--out");
  process.stderr.write(`${usage.commands.record}\n`);
  return Exit.unchecked;
}
