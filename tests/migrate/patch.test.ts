import { expect, test } from "vitest";
import { applyPatch, diffBudget, diffOf, overBudget } from "@/lib/migrate/patch";
import { removeRejected } from "@/lib/migrate/params";
import { callSites } from "@/lib/scan/callsites";
import { at } from "../support";

const file = "src/ask.py";
const text = `from openai import OpenAI

def ask(question):
    return OpenAI().chat.completions.create(
        model="gpt-4.1-mini",
        temperature=0.2,
        messages=[{"role": "user", "content": question}],
    )
`;
const ids = [{ file, before: "", after: "", reason: `${file}:5` }];

test("an ID is swapped whole, never inside a longer one", () => {
  const files = { [file]: `a = "gpt-4.1-mini"\nb = "gpt-4.1-mini-2025-04-14"\nc = "ft:gpt-4.1-mini:acme"` };
  const { files: next } = applyPatch(files, { ids, parameters: [], prompts: [] }, "gpt-4.1-mini", "gpt-6-luna");
  expect(next[file]).toContain('a = "gpt-6-luna"');
  expect(next[file]).toContain('b = "gpt-4.1-mini-2025-04-14"');
});

test("an edit outside the inventory is refused and the file isn't touched", () => {
  const prompts = [{ file: ".github/workflows/ci.yml", before: "a", after: "b", reason: "", caseIds: ["case-01"] }];
  const { files, refusals } = applyPatch({ [file]: text }, { ids, parameters: [], prompts }, "gpt-4.1-mini", "gpt-6-luna");
  expect(refusals).toMatchObject([{ rule: "inventory_only", subject: ".github/workflows/ci.yml" }]);
  expect(Object.keys(files)).toEqual([file]);
});

test("a parameter the successor rejected is removed with the provider's reason", () => {
  const rule = { model: "gpt-6-luna", param: "temperature", status: 400, message: "Unsupported parameter", learnedAt: at, runId: "r" };
  const parameters = removeRejected(callSites(file, text), { [file]: text }, [rule]);
  expect(parameters[0]?.reason).toContain("Unsupported parameter");
  const { files } = applyPatch({ [file]: text }, { ids, parameters, prompts: [] }, "gpt-4.1-mini", "gpt-6-luna");
  expect(files[file]).toBe(text.replace("        temperature=0.2,\n", "").replace("gpt-4.1-mini", "gpt-6-luna"));
});

test("a parameter the successor renamed is renamed, and its value stays", () => {
  const capped = text.replace("temperature=0.2", "max_tokens=500");
  const rule = { model: "gpt-6-luna", param: "max_tokens", status: 400, message: "Unsupported parameter. Use 'max_completion_tokens' instead.", learnedAt: at, runId: "r" };
  const parameters = removeRejected(callSites(file, capped), { [file]: capped }, [rule]);
  const { files } = applyPatch({ [file]: capped }, { ids, parameters, prompts: [] }, "gpt-4.1-mini", "gpt-6-luna");
  expect(files[file]).toBe(capped.replace("max_tokens=500", "max_completion_tokens=500").replace("gpt-4.1-mini", "gpt-6-luna"));
});

test("the diff budget counts files and lines", () => {
  const before = Object.fromEntries(Array.from({ length: diffBudget.files + 1 }, (_, index) => [`f${index}.py`, "a\n"]));
  const after = Object.fromEntries(Object.keys(before).map((name) => [name, "b\n"]));
  expect(overBudget(diffOf(before, after))).toContain("files");
  expect(overBudget(diffOf({ a: "" }, { a: "x\n".repeat(diffBudget.lines + 1) }))).toContain("lines");
  expect(overBudget(diffOf({ a: "x\n" }, { a: "y\n" }))).toBeNull();
});
