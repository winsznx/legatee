import { longDate } from "../lib/format";
import type { ParityRow } from "../lib/schemas/heir";
import type { StatusKind } from "../lib/schemas/status";

const statusWords: Record<StatusKind, string> = {
  retired: "Retired",
  rerouted: "Rerouted",
  dying: "Dying",
  fine: "Fine",
  no_successor: "No successor",
  unknown: "Unknown ID",
};

export const statusWord = (status: StatusKind, date: string | null) =>
  status === "dying" && date ? `Dying ${longDate(date)}` : statusWords[status];

const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

export const usage = {
  name: "legatee",
  commands: {
    scan: "pnpm legatee scan <path>",
    record: "pnpm legatee record --model <id> --in heldout.jsonl --out testament.jsonl",
    compare: "pnpm legatee compare --testament testament.jsonl --heir <url>",
  },
  heading: "Usage",
  unknownCommand: (command: string) => `Unknown command: ${command}`,
  missing: (name: string) => `Missing ${name}.`,
  notANumber: (name: string) => `${name} needs a number.`,
} as const;

export const scan = {
  summary: (ids: number, dying: number, date: string, model: string, location: string) =>
    `${plural(ids, "model ID")}. ${dying} dying, first on ${date} (${model} in ${location}).`,
  nothingDying: (ids: number, retired: number, rerouted: number) =>
    `${plural(ids, "model ID")}. None dying. ${retired} retired. ${rerouted} rerouted.`,
  none: (files: number) => `No model IDs found in ${plural(files, "file")}.`,
  scheduleUnreachable: (reason: string) => `Couldn't read a provider's schedule: ${reason}.`,
} as const;

export const record = {
  done: (recorded: number, total: number, model: string, cost: string | null) =>
    `Recorded ${recorded} of ${total} rows from ${model}.${cost ? ` Total cost ${cost}.` : ""}`,
  noKey: "Set OPENAI_API_KEY to record.",
  noPrice: (model: string) => `No price is known for ${model}, so --max-usd can't be kept.`,
  refused: (provider: string, status: number, message: string, row: number) =>
    `${provider} refused row ${row}: ${status}. ${message}`,
  capped: (row: number) => `Spend cap reached. Stopping at row ${row}. Run again with a higher --max-usd to continue.`,
  modelGone: (status: number) =>
    `That model no longer answers: ${status}. A testament can't be recorded after the shutdown.`,
  rateLimited: (provider: string, seconds: number, row: number) =>
    `${provider} asked us to wait ${seconds} s. Waited once. Stopping at row ${row}. Run again to continue from there.`,
} as const;

export const compare = {
  matched: (matched: number, total: number) => `Heir matched the old model on ${matched} of ${total} held-out rows.`,
  misses: (count: number) => `${plural(count, "miss", "misses")}.`,
  miss: ({ row, input, old, heir }: ParityRow) => `Row ${row}: ${JSON.stringify(input)}\n  old:  ${old}\n  heir: ${heir}`,
  refused: (row: number, status: number, message: string) => `The heir refused row ${row}: ${status}. ${message}`,
  timedOut: (row: number) => `The heir didn't answer row ${row} in time, twice.`,
  unreachable: (url: string) => `Couldn't reach ${url}.`,
} as const;
