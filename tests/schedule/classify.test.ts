import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseAnthropicDeprecations } from "@/lib/schedule/anthropic";
import { classify } from "@/lib/schedule/classify";
import { parseGoogleDeprecations } from "@/lib/schedule/google";
import { parseOpenAiDeprecations } from "@/lib/schedule/openai";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const today = "2026-12-29";
const entries = new Map(
  [
    ...parseOpenAiDeprecations(fixture("openai-deprecations.md"), today),
    ...parseAnthropicDeprecations(fixture("anthropic-deprecations.md"), today),
    ...parseGoogleDeprecations(fixture("google-deprecations.md"), today),
  ].map((entry) => [entry.modelId, entry]),
);

test.each([
  ["claude-sonnet-4-5-20250929", "retired", "2026-11-30"],
  ["gemini-2.5-flash", "rerouted", "2026-12-01"],
  ["gpt-4.1-mini", "dying", "2027-01-14"],
  ["claude-opus-5-6", "fine", null],
  ["ft:gpt-4.1-mini-2025-04-14:acme::A1b2C3", "no_successor", "2027-01-14"],
  ["gpt-made-up", "unknown", null],
])("%s is %s", (id, status, date) => {
  expect(classify(id, entries, today)).toMatchObject({ status, date });
});

test("a dying model is retired once its date arrives", () => {
  expect(classify("gpt-4.1-mini", entries, "2027-01-13").status).toBe("dying");
  expect(classify("gpt-4.1-mini", entries, "2027-01-14").status).toBe("retired");
});
