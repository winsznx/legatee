import { afterEach, expect, test, vi } from "vitest";
import { Budget } from "@/lib/guard/spend";
import { replayAll } from "@/lib/replay/run";
import { renderCase } from "@/lib/replay/cases";
import { rerouteSeen } from "@/lib/replay/reroute";
import type { ProviderReply } from "@/lib/schemas/replay";
import { memoryTrace, rejected, reply, replayCase, runner } from "../support";

const { askModel, askAgent } = vi.hoisted(() => ({ askModel: vi.fn(), askAgent: vi.fn() }));
vi.mock("@/lib/replay/ask", () => ({ askModel }));
vi.mock("@/lib/agents/model", async (original) => ({ ...(await original<object>()), askAgent }));

const answers = (old: ProviderReply, next: ProviderReply) =>
  askModel.mockImplementation(async (_provider: string, model: string) => (model === "gpt-4.1-mini" ? old : next));
const judged = (...meanings: ("same" | "different")[]) => {
  for (const meaning of meanings) {
    askAgent.mockResolvedValueOnce({ answer: { opinions: [{ id: "case-01", meaning, span: "" }] }, model: "gemini-3.5-flash-lite" });
  }
};
const texts = [reply("The sky is blue, mostly."), reply("Mostly, the sky is blue.")] as const;

afterEach(() => {
  vi.useRealTimers();
  askModel.mockReset();
  askAgent.mockReset();
});

test("the judge isn't asked when a code check fails", async () => {
  answers(reply("blue"), reply("green"));
  const [result] = await replayAll(runner(memoryTrace().trace), [replayCase()], new Map(), true);
  expect(result).toMatchObject({ verdict: "changed", decidedBy: "label", baseline: "paired" });
  expect(askAgent).not.toHaveBeenCalled();
});

test("the judge isn't asked when the texts match", async () => {
  answers(reply("blue"), reply("Blue"));
  const [result] = await replayAll(runner(memoryTrace().trace), [replayCase()], new Map(), true);
  expect(result).toMatchObject({ verdict: "holds", decidedBy: null });
  expect(askAgent).not.toHaveBeenCalled();
});

test.each([
  { opinions: ["same", "same"] as const, verdict: "holds" },
  { opinions: ["different", "different"] as const, verdict: "changed" },
  { opinions: ["same", "different"] as const, verdict: "disputed" },
])("opinions $opinions make the case $verdict", async ({ opinions, verdict }) => {
  answers(...texts);
  judged(...opinions);
  const [result] = await replayAll(runner(memoryTrace().trace), [replayCase()], new Map(), true);
  expect(result?.verdict).toBe(verdict);
  expect(result?.judge).toHaveLength(2);
});

test("a saved answer is the recorded baseline and the old model isn't called", async () => {
  answers(reply("green"), reply("blue"));
  const saved = new Map([["hash-01", { answer: reply("blue"), runId: "earlier" }]]);
  const [result] = await replayAll(runner(memoryTrace().trace), [replayCase()], saved, true);
  expect(result).toMatchObject({ verdict: "holds", baseline: "recorded" });
  expect(askModel).toHaveBeenCalledOnce();
});

test("a case keeps its hash when the store returns its keys in another order", () => {
  const template = { source: { file: "a.py", line: 1 }, scope: null, scopeHash: "", api: "chat" as const, system: "", user: "hi", tools: [], params: {} };
  const hashOf = (schema: Record<string, unknown>) =>
    renderCase({ ...template, responseFormat: { name: "answer", schema } }, 0, "case-01", {}, { origin: "repo", inputSource: null }).hash;
  expect(hashOf({ type: "object", required: ["a"] })).toBe(hashOf({ required: ["a"], type: "object" }));
  expect(hashOf({ type: "object", required: ["a"] })).not.toBe(hashOf({ type: "object", required: ["b"] }));
});

test("a rejected parameter is learned and left out of the next call", async () => {
  askModel.mockImplementation(async (_provider: string, _model: string, request: { params: object }) =>
    "temperature" in request.params ? rejected(400, "Unsupported parameter: temperature", "temperature") : reply("blue"),
  );
  const { trace } = memoryTrace();
  const context = runner(trace);
  const cases = [replayCase({ params: { temperature: 0 } })];
  const [first] = await replayAll(context, cases, new Map([["hash-01", { answer: reply("blue"), runId: "earlier" }]]), false);
  expect(first).toMatchObject({ verdict: "broken", decidedBy: "answered" });
  expect(context.rejected.get("gpt-6-luna:temperature")?.message).toContain("temperature");
  const [second] = await replayAll(context, cases, new Map([["hash-01", { answer: reply("blue"), runId: "earlier" }]]), false);
  expect(second?.verdict).toBe("holds");
});

test("a value out of range isn't learned as a rejected parameter", async () => {
  askModel.mockResolvedValue(rejected(400, "Invalid 'temperature': above the maximum value of 2.", "temperature"));
  const context = runner(memoryTrace().trace);
  await replayAll(context, [replayCase({ params: { temperature: 9 } })], new Map(), false);
  expect(context.rejected.size).toBe(0);
});

test("a second 429 stops the run after one stated wait", async () => {
  askModel.mockResolvedValue({ ...rejected(429, "slow down"), retryAfterSeconds: 20 });
  const { trace, guardrails } = memoryTrace();
  vi.useFakeTimers();
  const running = replayAll(runner(trace), [replayCase()], new Map(), false);
  await vi.advanceTimersByTimeAsync(19_000);
  expect(askModel).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1_000);
  expect((await running)[0]?.verdict).toBe("not_run");
  expect(askModel).toHaveBeenCalledTimes(2);
  expect((await guardrails()).map((event) => event.rule)).toEqual(["rate_limit"]);
});

test("an overloaded provider makes a case Not run, never Broken, and the other cases still run", async () => {
  askModel.mockImplementation(async (_provider: string, _model: string, { id }: { id: string }) => (id === "case-01" ? rejected(503, "high demand") : reply("blue")));
  vi.useFakeTimers();
  const { trace, guardrails } = memoryTrace();
  const running = replayAll(runner(trace), [replayCase(), replayCase({ id: "case-02" })], new Map(), false);
  await vi.advanceTimersByTimeAsync(15_000);
  const results = await running;
  expect(results.map((result) => result.verdict)).toEqual(["not_run", "holds"]);
  expect(results[0]?.note).toContain("answered 503 twice");
  expect(await guardrails()).toHaveLength(1);
});

test("a spent cap stops the run and says what wasn't run", async () => {
  answers(reply("blue"), reply("blue"));
  const { trace, guardrails } = memoryTrace();
  const results = await replayAll(runner(trace, { budget: Budget.fixed(1, 1) }), [replayCase(), replayCase({ id: "case-02" })], new Map(), true);
  expect(results.map((result) => result.verdict)).toEqual(["not_run", "not_run"]);
  expect(results[0]?.note).toContain("Spend cap of $1.00");
  expect((await guardrails())[0]?.rule).toBe("spend");
  expect(askModel).not.toHaveBeenCalled();
});

test("a reroute is seen only when another family answers", () => {
  const seen = rerouteSeen(reply("", { requested: "gemini-3.5-flash", answeredBy: "gemini-3.6-flash", requestId: "Pg02a_jrB6SCkdUPkPvrmA0" }));
  expect(seen).toMatchObject({ asked: "gemini-3.5-flash", answeredBy: "gemini-3.6-flash" });
  expect(rerouteSeen(reply("", { requested: "gpt-4.1-mini", answeredBy: "gpt-4.1-mini-2025-04-14" }))).toBeNull();
});
