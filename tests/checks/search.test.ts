import { afterEach, expect, test, vi } from "vitest";
import { searchTool } from "@/lib/providers/google";
import { searchIsRefused } from "@/lib/replay/search";
import type { Pair } from "@/lib/replay/run";
import { memoryTrace, rejected, replayCase, reply } from "../support";

const { askModel } = vi.hoisted(() => ({ askModel: vi.fn() }));
vi.mock("@/lib/replay/ask", () => ({ askModel }));
vi.mock("@/lib/providers/pace", () => ({ takeGoogleSlot: async () => undefined }));

const pair: Pair = { provider: "google", from: "gemini-2.5-flash", to: "gemini-3.5-flash-lite" };
const cases = [replayCase({ tools: [{ name: searchTool, description: "", parameters: {} }] })];

afterEach(() => askModel.mockReset());

test("a key that can't use Google Search is recorded as something no live call covered", async () => {
  askModel.mockResolvedValueOnce(rejected(429, "quota")).mockResolvedValueOnce(reply("Thursday"));
  const { trace, guardrails } = memoryTrace();
  expect(await searchIsRefused(pair, { google: "test-key" }, cases, trace)).toBe(true);
  expect((await guardrails())[0]).toMatchObject({ rule: "unverified", subject: pair.to });
});

test("a key that is out of quota for everything isn't blamed on search", async () => {
  askModel.mockResolvedValue(rejected(429, "quota"));
  const { trace, guardrails } = memoryTrace();
  expect(await searchIsRefused(pair, { google: "test-key" }, cases, trace)).toBe(false);
  expect(await guardrails()).toEqual([]);
});
