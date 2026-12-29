import { parseArgs, type ParseArgsConfig } from "node:util";
import { usage } from "./copy";

export class UsageError extends Error {}

export function readArgs<T extends NonNullable<ParseArgsConfig["options"]>>(args: string[], options: T) {
  try {
    return parseArgs({ args, options, allowPositionals: true, strict: true });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

export function required(value: string | undefined, name: string): string {
  if (!value) throw new UsageError(usage.missing(name));
  return value;
}
