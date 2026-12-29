import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseAnthropicDeprecations } from "@/lib/schedule/anthropic";
import { parseGoogleDeprecations } from "@/lib/schedule/google";
import { ScheduleShapeError } from "@/lib/schedule/markdown";
import { parseOpenAiCatalog, parseOpenAiDeprecations } from "@/lib/schedule/openai";
import { ScheduleEntry } from "@/lib/schemas/schedule";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const today = "2026-12-29";
const openai = parseOpenAiDeprecations(fixture("openai-deprecations.md"), today);
const anthropic = parseAnthropicDeprecations(fixture("anthropic-deprecations.md"), today);
const google = parseGoogleDeprecations(fixture("google-deprecations.md"), today);
const find = (entries: ScheduleEntry[], id: string) => entries.find((entry) => entry.modelId === id);

test("every parsed row satisfies the schema", () => {
  for (const entry of [...openai, ...anthropic, ...google]) expect(ScheduleEntry.safeParse(entry).success).toBe(true);
});

test.each([
  ["gpt-4o", "2027-01-14", "gpt-6-luna"],
  ["gpt-4o-2024-08-06", "2027-01-14", "gpt-6-luna"],
  ["gpt-4o-2024-11-20", "2027-01-14", "gpt-6-luna"],
  ["gpt-4o-mini", "2027-01-14", "gpt-6-luna"],
  ["gpt-4o-mini-2024-07-18", "2027-01-14", "gpt-6-luna"],
  ["gpt-4.1", "2027-01-14", "gpt-6-luna"],
  ["gpt-4.1-2025-04-14", "2027-01-14", "gpt-6-luna"],
  ["gpt-4.1-mini", "2027-01-14", "gpt-6-luna"],
  ["gpt-4.1-mini-2025-04-14", "2027-01-14", "gpt-6-luna"],
  ["gpt-realtime", "2027-01-20", "gpt-realtime-2.1"],
  ["gpt-audio", "2027-01-20", "gpt-audio-1.5"],
  ["gpt-4o-audio", "2027-01-20", "gpt-audio-1.5"],
  ["gpt-4o-realtime", "2027-01-20", "gpt-realtime-2.1"],
  ["gpt-realtime-mini", "2027-01-20", "gpt-realtime-2.1-mini"],
  ["gpt-audio-mini", "2027-01-20", "gpt-audio-1.5"],
  ["gpt-4o-mini-realtime", "2027-01-20", "gpt-realtime-2.1-mini"],
  ["gpt-4o-mini-audio", "2027-01-20", "gpt-audio-1.5"],
  ["gpt-4o-mini-transcribe-2025-03-20", "2027-01-20", "gpt-4o-mini-transcribe-2025-12-15"],
  ["whisper-1", "2027-02-26", "gpt-live-transcribe"],
  ["gpt-4o-transcribe", "2027-02-26", "gpt-live-transcribe"],
  ["gpt-4o-mini-transcribe", "2027-02-26", "gpt-live-transcribe"],
  ["gpt-4o-transcribe-diarize", "2027-02-26", "gpt-live-transcribe"],
  ["gpt-5.3-codex", "2027-04-01", "gpt-6.2-sol"],
  ["gpt-5.1", "2027-04-01", "gpt-6.2-sol"],
  ["gpt-5.4-nano", "2027-04-01", "gpt-6-luna"],
])("openai lists %s as dying on %s with %s next", (id, date, replacement) => {
  const entry = find(openai, id);
  expect(entry).toMatchObject({ state: "deprecated", shutdownDate: date });
  expect(entry?.replacements[0]).toBe(replacement);
});

test("openai's october notice date is read", () => {
  expect(find(openai, "gpt-4.1-mini")?.noticeDate).toBe("2026-10-14");
});

test.each([
  ["gpt-5", "2026-12-11"],
  ["gpt-5-mini", "2026-12-11"],
  ["gpt-5-nano", "2026-12-11"],
  ["gpt-5-pro", "2026-12-11"],
  ["o3", "2026-12-11"],
  ["o3-pro", "2026-12-11"],
  ["gpt-4", "2026-10-23"],
  ["gpt-4-turbo", "2026-10-23"],
  ["gpt-3.5-turbo", "2026-10-23"],
  ["gpt-4.1-nano", "2026-10-23"],
  ["o1", "2026-10-23"],
  ["o3-mini", "2026-10-23"],
  ["o4-mini", "2026-10-23"],
])("openai lists %s as shut down on %s", (id, date) => {
  expect(find(openai, id)).toMatchObject({ state: "retired", shutdownDate: date });
});

test("openai's fine-tuning rows are not mistaken for models", () => {
  expect(find(openai, "babbage-002")?.shutdownDate).toBe("2026-09-28");
});

test("openai's catalog adds active models only", () => {
  const catalog = parseOpenAiCatalog(fixture("openai-models.md"), openai);
  expect(find(catalog, "gpt-6-luna")?.state).toBe("active");
  expect(find(catalog, "gpt-4.1-mini")).toBeUndefined();
});

test.each([
  ["claude-opus-4-5-20251101", "deprecated", "2027-01-22", "claude-opus-5-6"],
  ["claude-opus-4-5", "deprecated", "2027-01-22", "claude-opus-5-6"],
  ["claude-sonnet-4-5-20250929", "retired", "2026-11-30", "claude-sonnet-5-6"],
  ["claude-opus-4-1-20250805", "retired", "2026-08-05", "claude-opus-4-8"],
  ["claude-sonnet-4-20250514", "retired", "2026-06-15", "claude-sonnet-5-5"],
  ["claude-opus-4-20250514", "retired", "2026-06-15", "claude-opus-4-8"],
  ["claude-3-haiku-20240307", "retired", "2026-04-20", "claude-haiku-4-5-20251001"],
])("anthropic lists %s as %s on %s", (id, state, date, replacement) => {
  const entry = find(anthropic, id);
  expect(entry).toMatchObject({ state, shutdownDate: date });
  expect(entry?.replacements[0]).toBe(replacement);
});

test.each(["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5", "claude-haiku-4-5-20251001"])(
  "anthropic lists %s as active with no date",
  (id) => {
    expect(find(anthropic, id)).toMatchObject({ state: "active", shutdownDate: null });
  },
);

test.each([
  ["gemini-2.5-flash", "gemini-3.5-flash-lite", "2026-12-01"],
  ["gemini-2.5-pro", "gemini-3.8-flash", "2026-12-01"],
  ["gemini-4-argon", "gemini-4-carbon", "2026-12-15"],
  ["gemini-3.5-flash", "gemini-3.6-flash", null],
  ["gemini-3.7-flash", "gemini-3.8-flash", null],
])("google routes %s to %s", (id, target, since) => {
  expect(find(google, id)?.reroute).toEqual({ target, since });
});

test("google's hard shutdowns carry no route", () => {
  expect(find(google, "gemini-3.1-flash-lite")).toMatchObject({ shutdownDate: "2027-05-07", reroute: null });
  expect(find(google, "gemini-2.0-flash")).toMatchObject({ state: "retired", shutdownDate: "2026-06-01", reroute: null });
  expect(find(google, "gemini-2.0-flash-lite")).toMatchObject({ state: "retired", shutdownDate: "2026-06-01" });
  expect(find(google, "lyria-realtime-exp")?.reroute).toBeNull();
});

test("a page that changed shape throws instead of returning less", () => {
  expect(() => parseOpenAiDeprecations("# Deprecations", today)).toThrow(ScheduleShapeError);
  expect(() => parseAnthropicDeprecations("# Deprecations", today)).toThrow(ScheduleShapeError);
  expect(() => parseGoogleDeprecations("# Deprecations", today)).toThrow(ScheduleShapeError);
});
