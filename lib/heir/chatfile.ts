import { createHash } from "node:crypto";
import { z } from "zod";
import { normalise } from "./rows";

const Turn = z.looseObject({ role: z.enum(["system", "developer", "user", "assistant"]), content: z.string() });
const ChatRow = z.looseObject({ messages: z.array(Turn).min(2) });

export interface ChatExample {
  system: string;
  input: string;
  answer: string;
}

export class ChatFileError extends Error {
  constructor(
    readonly line: number,
    readonly reason: string,
  ) {
    super(`Line ${line}: ${reason}`);
  }
}

function parseLine(line: string, number: number): ChatExample {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    throw new ChatFileError(number, "not valid JSON");
  }
  const row = ChatRow.safeParse(raw);
  if (!row.success) throw new ChatFileError(number, row.error.issues[0]?.message ?? "not a chat row");
  const last = row.data.messages.at(-1);
  if (last?.role !== "assistant") throw new ChatFileError(number, "the last message has to come from the assistant");
  const turns = row.data.messages.slice(0, -1);
  const isSystem = (role: string) => role === "system" || role === "developer";
  const input = turns.filter((turn) => !isSystem(turn.role)).map((turn) => turn.content).join("\n\n");
  if (!input.trim()) throw new ChatFileError(number, "there is no user message");
  return { system: turns.filter((turn) => isSystem(turn.role)).map((turn) => turn.content).join("\n\n"), input, answer: last.content };
}

export function parseChatFile(text: string): ChatExample[] {
  const rows = text.split("\n").flatMap((line, index) => (line.trim() ? [parseLine(line, index + 1)] : []));
  if (!rows.length) throw new ChatFileError(1, "the file is empty");
  return rows;
}

export function sharedSystem(rows: readonly ChatExample[]): string {
  const systems = new Set(rows.map((row) => row.system));
  if (systems.size > 1) throw new ChatFileError(rows.findIndex((row) => row.system !== rows[0]?.system) + 1, "its system message differs from line 1");
  return rows[0]?.system ?? "";
}

const share = 0.1;
const most = 500;

export function splitHeldOut(rows: readonly ChatExample[], seed: string): { heldOut: ChatExample[]; training: ChatExample[] } {
  const rank = (row: ChatExample) => createHash("sha256").update(`${seed}\n${normalise(row.input)}`).digest("hex");
  const unique = [...new Map(rows.map((row) => [normalise(row.input), row])).values()];
  const ranked = unique.map((row) => ({ row, key: rank(row) })).sort((a, b) => a.key.localeCompare(b.key));
  const chosen = new Set(ranked.slice(0, Math.min(most, Math.ceil(unique.length * share))).map(({ row }) => normalise(row.input)));
  return {
    heldOut: unique.filter((row) => chosen.has(normalise(row.input))),
    training: rows.filter((row) => !chosen.has(normalise(row.input))),
  };
}
