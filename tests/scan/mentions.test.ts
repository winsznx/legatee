import { expect, test } from "vitest";
import { mentionedFirst } from "@/lib/scan/mentions";

test("a prompt file the code loads by name comes before shorter paths", () => {
  const code = 'PROMPT = load_prompt("classifier")\nother = open("prompts/renderer.txt")';
  const files = ["docs/a.md", "README.md", "src/cairn/prompts/classifier.txt", "src/cairn/prompts/renderer.txt"];
  expect(mentionedFirst(files, code)).toEqual(["src/cairn/prompts/classifier.txt", "src/cairn/prompts/renderer.txt", "docs/a.md", "README.md"]);
});
