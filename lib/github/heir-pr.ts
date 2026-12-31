import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { heir as heirCopy, pullRequest as copy } from "../../content/copy";
import { longDate, providerNames } from "../format";
import { countParity, missesOf } from "../heir/parity";
import { toJsonl } from "../jsonl";
import { scheduleUrls } from "../schedule/sources";
import type { HeirRecord } from "../schemas/heir";
import type { PullRequestRef } from "../schemas/run";
import type { Trace } from "../trace/record";
import { openPullRequest } from "./pr";

export type WrapperLanguage = "python" | "typescript";
const sampleRate = 0.1;
const wrappers: Record<WrapperLanguage, string> = { python: "legatee_shadow.py", typescript: "legatee-shadow.ts" };
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

export function heirBody(heir: HeirRecord, language: WrapperLanguage, siteUrl: string): string {
  const { matched, total } = countParity(heir.parity);
  const { headings, heirChanged } = copy;
  const misses = missesOf(heir.parity).map((row) => `| ${row.row} | ${cell(row.input)} | ${cell(row.old)} | ${cell(row.heir)} | ${row.failedCheck} |`);
  return [
    ...(heir.standIn ? [`> ${heirCopy.standIn}`] : []),
    `## ${headings.dying}`,
    copy.heirNow(heir.oldModel, longDate(heir.shutdown), providerNames.openai, scheduleUrls.openai),
    `## ${headings.changed}`,
    [heirChanged.wrapper(`.legatee/${wrappers[language]}`), heirChanged.config, heirChanged.testament(heir.testament.length)].map((line) => `- ${line}`).join("\n"),
    copy.heirSends(sampleRate),
    copy.heirKey,
    `## ${headings.evidence}`,
    copy.heirEvidence(matched, total, heir.trainer?.trainer ?? ""),
    ["| Row | Input | Old answer | Heir answer | Failed check |", "| --- | --- | --- | --- | --- |", ...misses].join("\n"),
    `## ${headings.unchecked}`,
    `- ${copy.heirUnchecked}`,
    `## ${headings.trace}`,
    `${siteUrl}/runs/${heir.runId}`,
  ].join("\n\n");
}

export async function openHeirPullRequest(heir: HeirRecord, repo: string, language: WrapperLanguage, siteUrl: string, trace: Trace): Promise<PullRequestRef> {
  const body = heirBody(heir, language, siteUrl);
  const wrapper = await readFile(join(process.cwd(), "lib", "heir", "shadow", wrappers[language]), "utf8");
  const config = {
    slug: heir.slug,
    model: heir.slug,
    heir: `${siteUrl}/heir/${heir.slug}/v1`,
    shadow: `${siteUrl}/api/shadow`,
    cutover: heir.shutdown,
    sampleRate,
  };
  const from = heir.oldModel.replace(/^(ft:[^:]+).*/, "$1");
  return openPullRequest(
    {
      repo,
      branch: `legatee/heir-${heir.slug}-${heir.runId}`,
      title: copy.heirTitle(from, longDate(heir.shutdown)),
      commitMessage: `Add a trained heir for ${from} in shadow mode`,
      body,
      files: async () => ({
        [`.legatee/${wrappers[language]}`]: wrapper,
        ".legatee/legatee.json": `${JSON.stringify(config, null, 2)}\n`,
        ".legatee/testament/testament.jsonl": toJsonl(heir.testament),
        ".legatee/report.md": `${body}\n`,
      }),
    },
    trace,
  );
}
