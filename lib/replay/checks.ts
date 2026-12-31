import { parseJson } from "../providers/openai";
import type { CheckName, ProviderReply, ReplayCase } from "../schemas/replay";

export type CheckOutcome = { ok: true } | { ok: false; note: string };

const pass: CheckOutcome = { ok: true };
const fail = (note: string): CheckOutcome => ({ ok: false, note });

const labelLength = 48;
const shortText = 120;
const band = { low: 0.4, high: 2.5 };

const kindOf = (value: unknown) => (Array.isArray(value) ? "array" : value === null ? "null" : typeof value);
const isRecord = (value: unknown): value is Record<string, unknown> => kindOf(value) === "object";
const normal = (text: string) => text.trim().toLowerCase();

export const isLabel = (text: string) => {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= labelLength && !/[\n.!?,;:]/.test(trimmed.replace(/\?$/, ""));
};

type Check = (replay: ReplayCase, old: ProviderReply | null, next: ProviderReply) => CheckOutcome;

function shapeDifference(old: unknown, next: unknown, path = ""): string | null {
  if (kindOf(old) !== kindOf(next)) return `${path || "value"} was ${kindOf(old)}, now ${kindOf(next)}`;
  if (Array.isArray(old) && Array.isArray(next)) {
    return old.length && next.length ? shapeDifference(old[0], next[0], `${path}[]`) : null;
  }
  if (isRecord(old) && isRecord(next)) {
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
      const at = path ? `${path}.${key}` : key;
      if (!(key in next)) return `${at} is missing`;
      if (!(key in old)) return `${at} is new`;
      const inner = shapeDifference(old[key], next[key], at);
      if (inner) return inner;
    }
  }
  return null;
}

function enumDifference(schema: unknown, old: unknown, next: unknown, path = ""): string | null {
  if (!isRecord(schema)) return null;
  if (Array.isArray(schema.enum) && old !== next) return `${path || "value"} was ${String(old)}, now ${String(next)}`;
  if (isRecord(schema.properties) && isRecord(old) && isRecord(next)) {
    for (const [key, inner] of Object.entries(schema.properties)) {
      const found = enumDifference(inner, old[key], next[key], path ? `${path}.${key}` : key);
      if (found) return found;
    }
  }
  return null;
}

export const checks: Record<CheckName, Check> = {
  answered: (_, __, next) =>
    next.status >= 200 && next.status < 300 && !next.error
      ? pass
      : fail(`${next.requested} answered ${next.status}: ${next.error?.message ?? "no body"}`),

  format: ({ responseFormat, tools }, _, next) => {
    if (responseFormat) {
      const parsed = parseJson(next.text);
      if (!isRecord(parsed)) return fail("The answer isn't a JSON object.");
      const required = Array.isArray(responseFormat.schema.required) ? responseFormat.schema.required : [];
      const missing = required.find((key) => !(String(key) in parsed));
      return missing ? fail(`The answer has no ${String(missing)}.`) : pass;
    }
    const broken = next.toolCalls.find((call) => !isRecord(parseJson(call.arguments)));
    if (broken) return fail(`The arguments of ${broken.name} don't parse.`);
    return next.text.trim() || next.toolCalls.length || tools.length === 0 ? pass : fail("The answer is empty.");
  },

  tool: (_, old, next) => {
    if (!old) return pass;
    const [before, after] = [old.toolCalls[0], next.toolCalls[0]];
    if (before?.name !== after?.name) return fail(`Called ${after?.name ?? "no tool"} instead of ${before?.name ?? "no tool"}.`);
    if (!before || !after) return pass;
    const difference = shapeDifference(parseJson(before.arguments), parseJson(after.arguments));
    return difference ? fail(`Arguments of ${before.name}: ${difference}.`) : pass;
  },

  keys: ({ responseFormat }, old, next) => {
    if (!old || !responseFormat) return pass;
    const [before, after] = [parseJson(old.text), parseJson(next.text)];
    const difference = shapeDifference(before, after) ?? enumDifference(responseFormat.schema, before, after);
    return difference ? fail(`${difference}.`) : pass;
  },

  label: (_, old, next) => {
    if (!old || !isLabel(old.text)) return pass;
    return normal(old.text) === normal(next.text) ? pass : fail(`Was "${old.text.trim()}", now "${next.text.trim().slice(0, 80)}".`);
  },

  refusal: (_, old, next) => {
    if (!old || old.refusal === next.refusal) return pass;
    return fail(next.refusal ? "The successor refused and the old model didn't." : "The old model refused and the successor didn't.");
  },

  length: (_, old, next) => {
    if (!old) return pass;
    const [before, after] = [old.text.trim().length, next.text.trim().length];
    if (before < shortText && after < shortText * band.high) return pass;
    const ratio = after / Math.max(before, 1);
    return ratio >= band.low && ratio <= band.high ? pass : fail(`${after} characters against ${before}.`);
  },
};

const always: CheckName[] = ["answered", "format", "refusal"];

export function checksFor({ responseFormat, tools }: Pick<ReplayCase, "responseFormat" | "tools">): CheckName[] {
  if (responseFormat) return ["answered", "format", "keys", "refusal"];
  if (tools.length) return [...always.slice(0, 2), "tool", "refusal"];
  return ["answered", "format", "label", "refusal", "length"];
}

export const breaking: ReadonlySet<CheckName> = new Set(["answered", "format"]);

export function firstFailure(replay: ReplayCase, old: ProviderReply | null, next: ProviderReply) {
  for (const name of replay.checks) {
    const outcome = checks[name](replay, old, next);
    if (!outcome.ok) return { name, note: outcome.note };
  }
  return null;
}

export function sameContent(replay: ReplayCase, old: ProviderReply, next: ProviderReply): boolean {
  const canonical = (reply: ProviderReply) =>
    replay.responseFormat
      ? JSON.stringify(parseJson(reply.text))
      : reply.toolCalls.length
        ? JSON.stringify(reply.toolCalls.map((call) => [call.name, parseJson(call.arguments)]))
        : normal(reply.text);
  return canonical(old) === canonical(next);
}

export const readable = (reply: Pick<ProviderReply, "text" | "toolCalls">) =>
  reply.toolCalls.length
    ? reply.toolCalls.map((call) => `${call.name}(${call.arguments})`).join("\n")
    : reply.text;
