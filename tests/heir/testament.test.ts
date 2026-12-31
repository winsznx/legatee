import { expect, test } from "vitest";
import { ChatFileError, parseChatFile, splitHeldOut } from "@/lib/heir/chatfile";
import { compareRow, countParity, missesOf } from "@/lib/heir/parity";
import { recordTestament, testamentHash } from "@/lib/heir/testament";
import { buildTrainingFile, type Candidate } from "@/lib/heir/trainfile";
import type { TestamentRow } from "@/lib/schemas/heir";
import type { ProviderReply } from "@/lib/schemas/replay";
import { rejected, reply } from "../support";

const chatRow = (input: string, answer: string) =>
  JSON.stringify({ messages: [{ role: "system", content: "Sort it." }, { role: "user", content: input }, { role: "assistant", content: answer }] });

const record = async (ask: (input: string) => Promise<ProviderReply>, inputs = ["one", "two", "three"], recorded: number[] = []) => {
  const saved: TestamentRow[] = [];
  const waits: number[] = [];
  const end = await recordTestament({
    rows: inputs.map((input) => ({ input })),
    recorded: new Set(recorded),
    ask,
    save: (row) => saved.push(row),
    withinCap: () => true,
    concurrency: 1,
    wait: async (seconds) => void waits.push(seconds),
  });
  return { end, saved, waits };
};

test("every answer is saved with a hash that covers it", async () => {
  const { end, saved } = await record(async (input) => reply(`answer ${input}`));
  expect(end).toEqual({ kind: "done" });
  expect(saved.map((row) => row.answer)).toEqual(["answer one", "answer two", "answer three"]);
  const [row] = saved;
  if (!row) throw new Error("nothing saved");
  expect(testamentHash(row)).toBe(row.sha256);
  expect(testamentHash({ ...row, answer: "changed" })).not.toBe(row.sha256);
});

test("a second run continues from the rows it has", async () => {
  const { saved } = await record(async (input) => reply(input), undefined, [1, 2]);
  expect(saved.map((row) => row.row)).toEqual([3]);
});

test("a rate limit is waited out once, then recording stops", async () => {
  const { end, waits } = await record(async () => ({ ...rejected(429, "slow"), retryAfterSeconds: 20 }));
  expect(waits).toEqual([20]);
  expect(end).toEqual({ kind: "limited", seconds: 20, row: 1 });
});

test("a model that has been shut down ends the recording", async () => {
  expect((await record(async () => rejected(404, "gone"))).end).toEqual({ kind: "gone", status: 404 });
});

test("the split gives the same held-out rows every time, and none of them stay in training", () => {
  const rows = parseChatFile(Array.from({ length: 50 }, (_, index) => chatRow(`question number ${index}`, "a")).join("\n"));
  const [first, again] = [splitHeldOut(rows, "seed"), splitHeldOut(rows.toReversed(), "seed")];
  const inputs = (part: { input: string }[]) => part.map((row) => row.input).sort();
  expect(first.heldOut).toHaveLength(5);
  expect(inputs(again.heldOut)).toEqual(inputs(first.heldOut));
  expect(inputs(first.training).filter((input) => inputs(first.heldOut).includes(input))).toEqual([]);
});

test("duplicates, empty answers and leaked held-out rows are dropped and counted", () => {
  const row = (input: string, answer = "a", origin: Candidate["origin"] = "original"): Candidate => ({ input, answer, origin });
  const { rows, report } = buildTrainingFile(
    [row("where is my card"), row("Where is my card?"), row("why was I charged", " "), row("How do I top up my account today?"), row("change my pin", "b", "distilled")],
    ["how do i top up my account today"],
    (input) => input,
  );
  expect(report).toEqual({ read: 5, kept: 2, dropped: { duplicate: 1, empty: 1, leaked: 1 }, origins: { original: 1, distilled: 1, augmented: 0 } });
  expect(rows.map(({ origin }) => origin)).toEqual(["original", "distilled"]);
});

test.each([
  ["not json", "not valid JSON"],
  [JSON.stringify({ messages: [{ role: "assistant", content: "a" }, { role: "user", content: "q" }] }), "the last message has to come from the assistant"],
])("a bad training line is named with its number", (line, reason) => {
  try {
    parseChatFile(`${chatRow("q", "a")}\n${line}`);
    expect.unreachable();
  } catch (error) {
    expect(error).toBeInstanceOf(ChatFileError);
    expect(error).toMatchObject({ line: 2, reason });
  }
});

test("the misses are exactly the rows that didn't match", () => {
  const rows = [
    compareRow({ row: 1, input: "a", answer: "card_arrival", label: "card_arrival" }, reply("Card_arrival ")),
    compareRow({ row: 2, input: "b", answer: "card_arrival", label: "lost_card" }, reply("lost_card")),
    compareRow({ row: 3, input: "c", answer: "card_arrival", label: "card_arrival" }, rejected(500, "down")),
  ];
  const { matched, total } = countParity(rows);
  expect(missesOf(rows).map((row) => [row.row, row.failedCheck])).toEqual([[2, "label"], [3, "answered"]]);
  expect(missesOf(rows)).toHaveLength(total - matched);
  expect(countParity(rows)).toMatchObject({ oldRight: 2, heirRight: 2 });
});
