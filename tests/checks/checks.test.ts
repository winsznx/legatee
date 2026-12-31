import { expect, test } from "vitest";
import { checksFor, firstFailure } from "@/lib/replay/checks";
import type { CheckName, ProviderReply, ReplayCase } from "@/lib/schemas/replay";
import { rejected, reply, replayCase } from "../support";

const schema = {
  name: "answer",
  schema: { type: "object", required: ["mood"], properties: { mood: { type: "string", enum: ["calm", "angry"] }, score: { type: "number" } } },
};
const call = (name: string, args: string) => reply("", { toolCalls: [{ name, arguments: args }] });
const long = "The payment was sent on Monday and it takes three working days to arrive. ".repeat(4);

interface Row {
  check: CheckName;
  replay?: Partial<ReplayCase>;
  old: ProviderReply;
  good: ProviderReply;
  bad: ProviderReply;
}

const rows: Row[] = [
  { check: "answered", old: reply("ok"), good: reply("ok"), bad: rejected(400, "Unsupported parameter: temperature", "temperature") },
  { check: "format", replay: { responseFormat: schema }, old: reply('{"mood":"calm"}'), good: reply('{"mood":"calm"}'), bad: reply("calm") },
  { check: "tool", old: call("lookup", '{"id":1}'), good: call("lookup", '{"id":2}'), bad: call("lookup", '{"id":"2"}') },
  { check: "keys", replay: { responseFormat: schema }, old: reply('{"mood":"calm"}'), good: reply('{"mood":"calm"}'), bad: reply('{"mood":"angry"}') },
  { check: "label", old: reply("card_arrival"), good: reply(" Card_Arrival\n"), bad: reply("lost_card") },
  { check: "refusal", old: reply(long), good: reply(long), bad: reply(long, { refusal: true }) },
  { check: "length", old: reply(long), good: reply(long), bad: reply("No.") },
];

test.each(rows)("$check passes and fails on the right answers", ({ check, replay, old, good, bad }) => {
  const only = replayCase({ ...replay, checks: [check] });
  expect(firstFailure(only, old, good)).toBeNull();
  expect(firstFailure(only, old, bad)?.name).toBe(check);
});

test("a case runs the checks that fit its shape", () => {
  expect(checksFor({ responseFormat: schema, tools: [] })).toContain("keys");
  expect(checksFor({ responseFormat: null, tools: [{ name: "lookup", description: "", parameters: {} }] })).toContain("tool");
  expect(checksFor({ responseFormat: null, tools: [] })).not.toContain("tool");
});

test("an empty answer always fails, and a tool call alone doesn't", () => {
  expect(firstFailure(replayCase(), null, reply(" \n"))?.name).toBe("format");
  expect(firstFailure(replayCase(), null, call("lookup", "{}"))).toBeNull();
});

test("without an old answer only the successor's own failures count", () => {
  const replay = replayCase();
  expect(firstFailure(replay, null, reply("anything at all"))).toBeNull();
  expect(firstFailure(replay, null, rejected(404, "gone"))?.name).toBe("answered");
});
