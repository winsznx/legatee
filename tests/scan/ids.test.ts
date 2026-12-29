import { expect, test } from "vitest";
import { idsInGrepOutput, idsInLine } from "@/lib/scan/ids";

const ids = (text: string) => idsInLine(text).map((hit) => hit.modelId);

test.each([
  [`model="gpt-4.1-mini"`, ["gpt-4.1-mini"]],
  [`"openai/gpt-4o-2024-08-06"`, ["gpt-4o-2024-08-06"]],
  [`model: 'ft:gpt-4.1-mini-2025-04-14:acme::A1b2C3'`, ["ft:gpt-4.1-mini-2025-04-14:acme::A1b2C3"]],
  [`const m = "o3-mini";`, ["o3-mini"]],
  [`models/gemini-2.5-flash:generateContent`, ["gemini-2.5-flash"]],
  [`We moved to claude-sonnet-4-5-20250929.`, ["claude-sonnet-4-5-20250929"]],
  [`import x from "claude-code"; // foo3-mini`, []],
])("%s", (text, expected) => {
  expect(ids(text)).toEqual(expected);
});

test("hits keep their file and line, and secret files are left out", () => {
  const output = [`src/a.ts\0${7}\0model: "gpt-4o"`, `.env.production\0${1}\0MODEL=gpt-4o`, ""].join("\n");
  expect(idsInGrepOutput(output)).toEqual([{ modelId: "gpt-4o", provider: "openai", file: "src/a.ts", line: 7 }]);
});
