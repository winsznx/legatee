import { afterEach, expect, test, vi } from "vitest";
import { Budget } from "@/lib/guard/spend";
import { migrationLoop } from "@/lib/migrate/loop";
import { renderCase } from "@/lib/replay/cases";
import type { CallTemplate, CaseResult, MigrationPatch } from "@/lib/schemas/replay";
import { diffBudget } from "@/lib/migrate/patch";
import { at, memoryTrace, rejected, reply, runner } from "../support";

const { askModel, draftPrompts } = vi.hoisted(() => ({ askModel: vi.fn(), draftPrompts: vi.fn() }));
vi.mock("@/lib/replay/ask", () => ({ askModel }));
vi.mock("@/lib/agents/drafter", () => ({ draftPrompts }));

const file = "src/ask.py";
const files = { [file]: 'MODEL = "gpt-4.1-mini"\nPROMPT = "Name the colour of the sky."\n' };
const template: CallTemplate = {
  source: { file, line: 2 },
  scope: "ask",
  scopeHash: "scope",
  api: "chat",
  system: "",
  user: "Name the colour of the sky.",
  tools: [],
  responseFormat: null,
  params: {},
};
const replay = renderCase(template, 0, "case-01", {}, { origin: "repo", inputSource: null });
const before: CaseResult[] = [
  { caseId: "case-01", verdict: "changed", decidedBy: "label", note: "", baseline: "paired", old: reply("blue"), next: reply("azure"), judge: [] },
];
const ids: MigrationPatch["ids"] = [{ file, before: "", after: "", reason: `${file}:1` }];
const input = { files, sites: [], set: { templates: [template], cases: [replay] }, before, ids, maxIterations: 2 };
const edit = (path: string) => ({
  file: path,
  before: "Name the colour of the sky.",
  after: "Name the colour of the sky in one common word.",
  reason: "Ask for one word",
  caseIds: ["case-01"],
});

afterEach(() => {
  askModel.mockReset();
  draftPrompts.mockReset();
});

test("an edit that makes the case hold is kept, and only inventory files change", async () => {
  draftPrompts.mockResolvedValue([edit(file)]);
  askModel.mockResolvedValue(reply("blue"));
  const result = await migrationLoop(runner(memoryTrace().trace), input);
  expect(result.after[0]?.verdict).toBe("holds");
  expect(result.files).toEqual({ [file]: 'MODEL = "gpt-6-luna"\nPROMPT = "Name the colour of the sky in one common word."\n' });
  expect(result).toMatchObject({ iterations: 1, stopped: null });
});

test("an edit that doesn't help is dropped, and the loop ends at the iteration cap", async () => {
  draftPrompts.mockResolvedValue([edit(file)]);
  askModel.mockResolvedValue(reply("teal"));
  const result = await migrationLoop(runner(memoryTrace().trace), input);
  expect(result.patch.prompts).toEqual([]);
  expect(result).toMatchObject({ iterations: 2, stopped: "Iteration cap of 2 reached." });
});

test("an edit to a file outside the inventory is blocked and recorded", async () => {
  draftPrompts.mockResolvedValue([edit("deploy/secrets.py")]);
  const { trace, guardrails } = memoryTrace();
  const result = await migrationLoop(runner(trace), input);
  expect(result.stopped).toBe("An edit was refused.");
  expect(Object.keys(result.files)).toEqual([file]);
  expect(await guardrails()).toMatchObject([{ rule: "inventory_only", subject: "deploy/secrets.py" }]);
  expect(askModel).not.toHaveBeenCalled();
});

test("a loop that hits the spend cap keeps the last good patch", async () => {
  draftPrompts.mockResolvedValue([edit(file)]);
  const { trace, guardrails } = memoryTrace();
  const result = await migrationLoop(runner(trace, { budget: Budget.fixed(1, 1) }), { ...input, maxIterations: 1 });
  expect(result.patch.prompts).toEqual([]);
  expect(result.after[0]?.verdict).toBe("changed");
  expect((await guardrails())[0]?.rule).toBe("spend");
});

test("a case broken by a rejected parameter runs again without it, before any prompt edit", async () => {
  const cased = renderCase({ ...template, params: { max_tokens: 50 } }, 0, "case-01", {}, { origin: "repo", inputSource: null });
  const message = "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead.";
  const rule = { model: "gpt-6-luna", param: "max_tokens", status: 400, message, learnedAt: at, runId: "test-run" };
  const failed: CaseResult[] = [
    { caseId: "case-01", verdict: "broken", decidedBy: "answered", note: "", baseline: "paired", old: reply("blue"), next: rejected(400, message, "max_tokens"), judge: [] },
  ];
  askModel.mockResolvedValue(reply("blue"));
  const context = runner(memoryTrace().trace, { rejected: new Map([["gpt-6-luna:max_tokens", rule]]) });
  const result = await migrationLoop(context, { ...input, set: { templates: [template], cases: [cased] }, before: failed });
  expect(result.after).toMatchObject([{ verdict: "holds", baseline: "paired" }]);
  expect(askModel.mock.calls[0]?.[2]).toMatchObject({ params: { max_completion_tokens: 50 } });
  expect(draftPrompts).not.toHaveBeenCalled();
});

test("a patch over the diff budget is stopped even with no prompt edit", async () => {
  const { trace, guardrails } = memoryTrace();
  const many = { [file]: 'm = "gpt-4.1-mini"\n'.repeat(diffBudget.lines) };
  const result = await migrationLoop(runner(trace), { ...input, files: many, before: [] });
  expect(result.stopped).toContain(`The budget is ${diffBudget.lines}`);
  expect(await guardrails()).toMatchObject([{ rule: "diff_budget" }]);
});
