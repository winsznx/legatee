import { afterEach, expect, test, vi } from "vitest";
import { costOf, estimateUsd, priceOf } from "@/lib/guard/prices";
import { redact } from "@/lib/guard/redact";
import { hashKey, sameHash, seal, unseal } from "@/lib/guard/seal";
import { Budget, SpendCapError } from "@/lib/guard/spend";
import { takeTurn, visitorLimits } from "@/lib/guard/limits";
import { parseRepoUrl } from "@/lib/repo-url";
import { inspect, maxFileBytes } from "@/lib/scan/inspect";
import { memoryTrace } from "../support";

const { countUse, spentToday } = vi.hoisted(() => ({ countUse: vi.fn(), spentToday: vi.fn() }));
vi.mock("@/lib/store/queries", () => ({ countUse, spentToday, addEvents: vi.fn(), addCost: vi.fn() }));

afterEach(() => vi.unstubAllEnvs());

test.each([
  ["https://github.com/owner/repo", "owner/repo"],
  ["github.com/owner/repo.git", "owner/repo"],
  [" https://www.github.com/owner/repo/tree/main/src ", "owner/repo"],
  ["https://github.com/owner", null],
  ["https://gitlab.com/owner/repo", null],
  ["https://github.com/owner/..", null],
  ["https://evil.example/github.com/owner/repo", null],
])("%s reads as %s", (url, repo) => expect(parseRepoUrl(url)).toBe(repo));

test("keys, private keys and logins are redacted, and prose isn't", () => {
  const key = ["sk", "proj", "a1B2c3D4e5F6g7H8i9J0"].join("-");
  expect(redact(`key=${key} https://user:pass@host/x`)).toBe("key=[redacted] https://[redacted]@host/x");
  expect(redact("-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----")).toBe("[redacted]\n\n");
  expect(redact("the sky is blue")).toBe("the sky is blue");
});

test("text shaped like a key never reaches the trace", async () => {
  const { trace, events } = memoryTrace();
  const key = ["ghp", "a1B2c3D4e5F6g7H8i9J0k1"].join("_");
  await trace.tool("provider.call", { prompt: key }, async () => key);
  await trace.flush();
  expect(JSON.stringify(events)).not.toContain(key);
});

test("a provider key is sealed, opened again, and refused when altered", () => {
  vi.stubEnv("KEY_ENCRYPTION_SECRET", "test secret");
  const sealed = seal("my key");
  expect(sealed).not.toContain("my key");
  expect(unseal(sealed)).toBe("my key");
  expect(() => unseal(`${sealed.slice(0, -2)}AA`)).toThrow();
  expect([sameHash("my key", hashKey("my key")), sameHash("other", hashKey("my key"))]).toEqual([true, false]);
});

test("the run cap and the daily cap both stop a call before it is made", async () => {
  vi.stubEnv("LEGATEE_RUN_CAP_USD", "2");
  vi.stubEnv("LEGATEE_DAILY_CAP_USD", "3");
  spentToday.mockResolvedValue(2.5);
  const budget = await Budget.open({ capUsd: 10 });
  budget.check();
  budget.add(0.5);
  expect(() => budget.check()).toThrow(SpendCapError);
  spentToday.mockResolvedValue(0);
  const run = await Budget.open({ capUsd: 10 });
  run.add(2);
  expect(() => run.check()).toThrow("Spend cap of $2.00");
});

test("a fine-tuned model is priced at its own rate", () => {
  expect(priceOf("ft:gpt-4.1-mini-2025-04-14:acme::A1b2C3")?.input).toBe(0.8);
  expect(priceOf("gpt-4.1-mini-2025-04-14")?.input).toBe(0.4);
  expect(estimateUsd("gpt-4.1-mini", ["x".repeat(4_000_000)], [])).toBeCloseTo(0.4);
  expect(estimateUsd("no-such-model", ["x"], [])).toBeNull();
});

test("every provider counts toward the cap, and a model with no known price counts at the dearest one", () => {
  const usage = { input: 1_000_000, cached: 0, output: 0 };
  expect(["gpt-6-luna", "claude-sonnet-5-6", "gemini-3.5-flash-lite"].map((model) => costOf(model, usage))).toEqual([0.1, 2, 0.3]);
  expect(costOf("claude-haiku-4-5-20251001", usage)).toBe(1);
  expect(costOf("no-such-model", usage)).toBe(30);
});

test("calls on the owner's key count toward the run cap and never the daily one", async () => {
  vi.stubEnv("LEGATEE_DAILY_CAP_USD", "3");
  spentToday.mockResolvedValue(2.9);
  const budget = await Budget.open({ capUsd: 10, ownKey: true });
  budget.add(5, budget.replayPayer);
  expect(() => budget.check()).not.toThrow();
  budget.add(0.1);
  expect(() => budget.check()).toThrow("Spend cap of $3.00");
  expect(() => budget.check(budget.replayPayer)).not.toThrow();
});

test("a visitor is refused after the hourly limit", async () => {
  countUse.mockResolvedValue(visitorLimits.scan);
  expect(await takeTurn("scan", "someone")).toEqual({ allowed: true });
  countUse.mockResolvedValue(visitorLimits.scan + 1);
  expect(await takeTurn("scan", "someone")).toEqual({ allowed: false, scope: "visitor", limit: visitorLimits.scan });
});

test("secret files and files over the size limit are listed and never read", async () => {
  const listed = [[".env", 20], ["app.py", 40], ["dump.json", maxFileBytes + 1]].map(([file, size]) => `100644 blob abc ${size}\t${file}`).join("\0");
  const read = vi.fn(async () => 'model = "gpt-4.1-mini"');
  const grep = [".env", "app.py", "dump.json"].map((file) => `${file}\0${1}\0model = "gpt-4.1-mini"`).join("\n");
  const git = async ([command]: string[]) => ({ exitCode: 0, stdout: command === "ls-tree" ? listed : command === "grep" ? grep : "abc123" });
  const found = await inspect({ git, read });
  expect(found.skipped).toEqual([{ file: ".env", reason: "secret" }, { file: "dump.json", reason: "too_large" }]);
  expect(found.hits.map((hit) => hit.file)).toEqual(["app.py"]);
  expect(read).toHaveBeenCalledTimes(1);
});
