import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { costOf, priceOf } from "../lib/guard/prices";
import { recordTestament, type RecordingEnd } from "../lib/heir/testament";
import { parseJsonl } from "../lib/jsonl";
import { chat } from "../lib/providers/openai";
import { HeldOutRow, TestamentRow } from "../lib/schemas/heir";
import { readArgs, required, UsageError } from "./args";
import { record as copy, usage } from "./copy";
import { Exit } from "./exit";

const concurrency = 16;

export async function record(args: string[]): Promise<Exit> {
  const { values } = readArgs(args, {
    model: { type: "string" },
    in: { type: "string" },
    out: { type: "string" },
    system: { type: "string" },
    "max-usd": { type: "string" },
    json: { type: "boolean" },
  });
  const model = required(values.model, "--model");
  const input = required(values.in, "--in");
  const out = required(values.out, "--out");
  const cap = Number(values["max-usd"] ?? Number.POSITIVE_INFINITY);
  if (Number.isNaN(cap)) throw new UsageError(usage.notANumber("--max-usd"));
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    process.stderr.write(`${copy.noKey}\n`);
    return Exit.unchecked;
  }
  if (values["max-usd"] && !priceOf(model)) throw new UsageError(copy.noPrice(model));

  const rows = parseJsonl(readFileSync(input, "utf8"), HeldOutRow);
  const saved = existsSync(out) ? parseJsonl(readFileSync(out, "utf8"), TestamentRow) : [];
  const system = values.system ? [{ role: "system", content: readFileSync(values.system, "utf8") }] : [];
  let spent = saved.reduce((sum, row) => sum + costOf(model, row.usage), 0);
  let count = saved.length;
  let params: { temperature?: number } = { temperature: 0 };
  const ask = async (text: string) => {
    const send = () => chat({ model, key, messages: [...system, { role: "user", content: text }], params });
    const reply = await send();
    if (reply.status !== 400 || reply.error?.param !== "temperature") return reply;
    params = {};
    return send();
  };

  const end = await recordTestament({
    rows,
    recorded: new Set(saved.map((row) => row.row)),
    ask,
    save: (row) => {
      appendFileSync(out, `${JSON.stringify(row)}\n`);
      spent += costOf(model, row.usage);
      count += 1;
    },
    withinCap: () => spent < cap,
    concurrency,
  });

  const cost = priceOf(model) ? `$${spent.toFixed(2)}` : null;
  if (values.json) {
    process.stdout.write(`${JSON.stringify({ model, recorded: count, total: rows.length, costUsd: cost && spent, end })}\n`);
  } else {
    if (end.kind !== "done") process.stderr.write(`${explain(end)}\n`);
    process.stdout.write(`${copy.done(count, rows.length, model, cost)}\n`);
  }
  return end.kind === "done" ? Exit.clean : Exit.unchecked;
}

function explain(end: Exclude<RecordingEnd, { kind: "done" }>): string {
  switch (end.kind) {
    case "gone":
      return copy.modelGone(end.status);
    case "limited":
      return copy.rateLimited("OpenAI", end.seconds, end.row);
    case "refused":
      return copy.refused("OpenAI", end.status, end.message, end.row);
    case "capped":
      return copy.capped(end.row);
  }
}
