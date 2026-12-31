import { readFileSync } from "node:fs";
import { mapLimit } from "../lib/concurrency";
import { compareRow, countParity, missesOf } from "../lib/heir/parity";
import { parseJsonl } from "../lib/jsonl";
import { chat } from "../lib/providers/openai";
import { TestamentRow } from "../lib/schemas/heir";
import type { ProviderReply } from "../lib/schemas/replay";
import { readArgs, required } from "./args";
import { compare as copy } from "./copy";
import { Exit } from "./exit";

const concurrency = 2;

class HeirRefusedError extends Error {}

const baseUrlOf = (url: string) => url.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");

export async function compare(args: string[]): Promise<Exit> {
  const { values } = readArgs(args, {
    testament: { type: "string" },
    heir: { type: "string" },
    model: { type: "string", default: "heir" },
    system: { type: "string" },
    json: { type: "boolean" },
  });
  const testament = parseJsonl(readFileSync(required(values.testament, "--testament"), "utf8"), TestamentRow);
  const baseUrl = baseUrlOf(required(values.heir, "--heir"));
  const system = values.system ? [{ role: "system", content: readFileSync(values.system, "utf8") }] : [];
  const { model } = values;
  const key = process.env.LEGATEE_HEIR_KEY ?? "";

  async function ask(row: TestamentRow, again = true): Promise<ProviderReply> {
    const reply = await send(row).catch((error: unknown) => {
      if (error instanceof Error && error.name === "TimeoutError") return null;
      throw error;
    });
    if (!reply) {
      if (again) return ask(row, false);
      throw new HeirRefusedError(copy.timedOut(row.row));
    }
    if (reply.error) throw new HeirRefusedError(copy.refused(row.row, reply.status, reply.error.message));
    return reply;
  }
  const send = (row: TestamentRow) =>
    chat({ provider: "heir", baseUrl, model, key, messages: [...system, { role: "user", content: row.input }], params: { temperature: 0 } });

  try {
    const ordered = testament.toSorted((a, b) => a.row - b.row);
    const rows = await mapLimit(ordered, concurrency, async (row) => compareRow(row, await ask(row)));
    const { matched, total } = countParity(rows);
    const misses = missesOf(rows);
    if (values.json) {
      process.stdout.write(`${JSON.stringify({ total, matched, misses }, null, 2)}\n`);
    } else {
      process.stdout.write(`${[copy.matched(matched, total), copy.misses(misses.length), ...misses.map(copy.miss)].join("\n")}\n`);
    }
    return misses.length ? Exit.attention : Exit.clean;
  } catch (error) {
    if (!(error instanceof HeirRefusedError || error instanceof TypeError)) throw error;
    process.stderr.write(`${error instanceof TypeError ? copy.unreachable(baseUrl) : error.message}\n`);
    return Exit.unchecked;
  }
}
