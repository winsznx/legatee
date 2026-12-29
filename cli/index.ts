import { UsageError } from "./args";
import { compare } from "./compare";
import { usage } from "./copy";
import { Exit } from "./exit";
import { record } from "./record";
import { scan } from "./scan";

const commands = new Map([
  ["scan", scan],
  ["record", record],
  ["compare", compare],
]);

const help = [usage.heading, ...Object.values(usage.commands).map((line) => `  ${line}`), ""].join("\n");

async function main([name, ...args]: string[]): Promise<Exit> {
  if (!name || name === "--help") {
    process.stdout.write(help);
    return name ? Exit.clean : Exit.usage;
  }
  const command = commands.get(name);
  if (!command) throw new UsageError(usage.unknownCommand(name));
  return command(args);
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  process.stderr.write(`${error.message}\n${help}`);
  process.exitCode = Exit.usage;
}
