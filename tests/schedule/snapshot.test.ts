import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { parseOpenAiDeprecations } from "@/lib/schedule/openai";
import { changesBetween, currentSchedules } from "@/lib/schedule/snapshot";
import type { ScheduleSnapshot } from "@/lib/schemas/schedule";
import type { Provider } from "@/lib/schemas/status";
import { readFileSync } from "node:fs";
import { memoryTrace } from "../support";

const { latestSnapshots, saveSnapshot } = vi.hoisted(() => ({ latestSnapshots: vi.fn(), saveSnapshot: vi.fn() }));
vi.mock("@/lib/store/queries", () => ({ latestSnapshots, saveSnapshot }));
vi.mock("@/lib/store/files", () => ({ hasBlob: () => false, putPrivate: vi.fn() }));

const page = readFileSync(new URL("./fixtures/openai-deprecations.md", import.meta.url), "utf8");
const snapshotOf = (text: string, provider: Provider = "openai"): ScheduleSnapshot => ({
  provider,
  url: "https://example.com/deprecations",
  fetchedAt: "2026-12-29T23:18:24.020Z",
  sha256: "a".repeat(64),
  bytes: text.length,
  entries: parseOpenAiDeprecations(text, "2026-12-29"),
});

beforeEach(() => latestSnapshots.mockImplementation(async (provider: Provider) => [snapshotOf(page, provider)]));
afterEach(() => vi.unstubAllGlobals());

test("the same page twice has no changes", () => {
  expect(changesBetween(snapshotOf(page), snapshotOf(page))).toEqual([]);
});

test("a moved date, a new row and a missing row each make one change", () => {
  const before = snapshotOf(page);
  const [first, second, ...rest] = before.entries;
  if (!first || !second) throw new Error("The fixture has no rows");
  const after = { ...before, entries: [{ ...first, shutdownDate: "2027-12-31" }, { ...second, modelId: "gpt-new" }, ...rest] };
  expect(changesBetween(before, after).map(({ modelId, change }) => [modelId, change])).toEqual([
    [first.modelId, "date"],
    ["gpt-new", "added"],
    [second.modelId, "removed"],
  ]);
});

test("a page with a broken table falls back to the last snapshot", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("# Deprecations\n\nNothing here looks like a table.")));
  const reads = await currentSchedules(memoryTrace().trace, { force: true });
  expect(reads.map(({ problem }) => problem)).toEqual(["changed_shape", "changed_shape", "changed_shape"]);
  expect(reads[0]?.snapshot.sha256).toBe("a".repeat(64));
  expect(saveSnapshot).not.toHaveBeenCalled();
});

test("a page that can't be reached falls back to the last snapshot", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
  const reads = await currentSchedules(memoryTrace().trace, { force: true });
  expect(reads.map(({ problem }) => problem)).toEqual(["unreachable", "unreachable", "unreachable"]);
});
