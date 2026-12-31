import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { AgentBlockedError, askAgent } from "@/lib/agents/model";
import { judgeFor } from "@/lib/agents/router";
import { Budget } from "@/lib/guard/spend";
import { memoryTrace } from "../support";

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock("ai", async (original) => ({ ...(await original<object>()), generateText }));

const answered = (output: unknown) => ({ output, usage: { inputTokens: 1, outputTokens: 1 }, response: { id: "resp" } });
const question = {
  agent: "Drafter" as const,
  models: judgeFor("google"),
  schema: z.object({ colour: z.string() }),
  system: "",
  prompt: "Which colour?",
  accept: ({ colour }: { colour: string }) => (colour === "blue" ? null : "Say blue."),
};

afterEach(() => generateText.mockReset());

test("a refused answer is retried once with the reason", async () => {
  generateText.mockResolvedValueOnce(answered({ colour: "red" })).mockResolvedValueOnce(answered({ colour: "blue" }));
  const { answer } = await askAgent(question, memoryTrace().trace, Budget.fixed(1));
  expect(answer).toEqual({ colour: "blue" });
  expect(generateText.mock.calls[1]?.[0].prompt).toContain("Your last answer was refused: Say blue.");
});

test("a second bad answer blocks the step and is recorded", async () => {
  generateText.mockResolvedValue(answered({ colour: "red" }));
  const { trace, guardrails } = memoryTrace();
  await expect(askAgent(question, trace, Budget.fixed(1))).rejects.toThrow(AgentBlockedError);
  expect(generateText).toHaveBeenCalledTimes(2);
  expect((await guardrails())[0]?.rule).toBe("schema");
});

test("a model that times out hands over to its fallback", async () => {
  generateText.mockRejectedValueOnce(new DOMException("too slow", "TimeoutError")).mockResolvedValueOnce(answered({ colour: "blue" }));
  const { model } = await askAgent(question, memoryTrace().trace, Budget.fixed(1));
  expect(model).toBe(judgeFor("google")[1]?.id);
});

test("agents get no tools", async () => {
  generateText.mockResolvedValue(answered({ colour: "blue" }));
  await askAgent(question, memoryTrace().trace, Budget.fixed(1));
  expect(generateText.mock.calls[0]?.[0]).not.toHaveProperty("tools");
});

test("a judge never shares a provider with the pair it judges", () => {
  expect(judgeFor("openai").map((model) => model.provider)).not.toContain("openai");
  expect(judgeFor("google").map((model) => model.provider)).not.toContain("google");
});
