import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseAnthropicDeprecations } from "@/lib/schedule/anthropic";
import { classify } from "@/lib/schedule/classify";
import { parseGoogleDeprecations } from "@/lib/schedule/google";
import { parseOpenAiCatalog, parseOpenAiDeprecations } from "@/lib/schedule/openai";
import { gitGrepPattern, idsInGrepOutput } from "@/lib/scan/ids";

const page = (name: string) => readFileSync(`tests/schedule/fixtures/${name}`, "utf8");
const today = new Date().toISOString().slice(0, 10);
const scheduled = parseOpenAiDeprecations(page("openai-deprecations.md"), today);
const entries = new Map(
  [
    ...scheduled,
    ...parseOpenAiCatalog(page("openai-models.md"), scheduled),
    ...parseAnthropicDeprecations(page("anthropic-deprecations.md"), today),
    ...parseGoogleDeprecations(page("google-deprecations.md"), today),
  ].map((entry) => [entry.modelId, entry]),
);

for (const root of process.argv.slice(2)) {
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 1 << 28 });
  const hits = idsInGrepOutput(git("grep", "-nIzE", gitGrepPattern)).map((hit) => ({
    ...hit,
    ...classify(hit.modelId, entries, today),
    entry: undefined,
  }));
  process.stdout.write(`${JSON.stringify({ root, commit: git("rev-parse", "HEAD").trim(), hits })}\n`);
}
