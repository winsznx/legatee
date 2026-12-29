import { readArgs, required } from "./args";
import { usage } from "./copy";
import { Exit } from "./exit";

export async function scan(args: string[]): Promise<Exit> {
  const { positionals } = readArgs(args, { json: { type: "boolean" } });
  required(positionals[0], "<path>");
  process.stderr.write(`${usage.commands.scan}\n`);
  return Exit.unchecked;
}
