import { readArgs, required } from "./args";
import { usage } from "./copy";
import { Exit } from "./exit";

export async function compare(args: string[]): Promise<Exit> {
  const { values } = readArgs(args, {
    testament: { type: "string" },
    heir: { type: "string" },
    json: { type: "boolean" },
  });
  required(values.testament, "--testament");
  required(values.heir, "--heir");
  process.stderr.write(`${usage.commands.compare}\n`);
  return Exit.unchecked;
}
