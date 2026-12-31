import { baselineWords, labelWords, pullRequest as copy, statusWords, verdictWords } from "../../content/copy";
import { longDate, providerNames } from "../format";
import { applyPatch, diffOf, overBudget } from "../migrate/patch";
import { readable } from "../replay/checks";
import { countVerdicts } from "../replay/verdict";
import type { CaseResult } from "../schemas/replay";
import type { Migration, PullRequestRef } from "../schemas/run";
import type { StatusKind } from "../schemas/status";
import type { Trace } from "../trace/record";
import { openPullRequest, PullRequestError } from "./pr";

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length)} [cut]` : text);
const quote = (text: string) =>
  text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

const folder = ".legatee";
const gone = new Set<StatusKind>(["retired", "rerouted", "dying", "no_successor"]);

function shutdownOf(migration: Migration): { date: string | null; url: string | null; status: string | null } {
  const finding = migration.inventory.findings.find((candidate) => candidate.modelId === migration.from);
  const snapshot = migration.inventory.snapshots.find((candidate) => candidate.provider === migration.provider);
  return { date: finding?.date ?? null, url: snapshot?.url ?? null, status: finding?.status ?? null };
}

export function migrationTitle(migration: Migration): string {
  const { date, status } = shutdownOf(migration);
  return status === "dying" && date ? copy.title(migration.from, migration.to, longDate(date)) : copy.titleGone(migration.from, migration.to);
}

export function migrationBody(migration: Migration, traceUrl: string): string {
  const { from, to, provider, cases, after, patch, unchecked, stopped, commit } = { ...migration, commit: migration.inventory.commit };
  const { date, url, status } = shutdownOf(migration);
  const counts = countVerdicts(after);
  const caseOf = new Map(cases.map((replay) => [replay.id, replay]));
  const generated = cases.filter((replay) => replay.origin === "generated").length;
  const list = (items: string[]) => (items.length ? items.map((item) => `- ${item}`).join("\n") : `- ${copy.none}`);
  const open = after.filter((result) => result.verdict !== "holds" && result.verdict !== "not_run");
  const others = Object.entries(
    Object.groupBy(
      migration.inventory.findings.filter(({ modelId, status: at }) => modelId !== from && gone.has(at)),
      ({ modelId }) => modelId,
    ),
  );
  const skipped = after.filter((result) => result.verdict === "not_run");

  const evidence = after.map((result) => {
    const replay = caseOf.get(result.caseId);
    const origin = replay?.origin === "generated" ? labelWords.generated : copy.fromRepo;
    return `| ${result.caseId} | ${replay ? `${replay.source.file}:${replay.source.line}` : ""} | ${origin} | ${baselineWords[result.baseline]} | ${verdictWords[result.verdict]} | ${cell(clip(result.note, 160))} |`;
  });

  return [
    `## ${copy.headings.dying}`,
    copy.dying[status === "retired" || status === "rerouted" ? status : "dying"](from, date ? longDate(date) : "", providerNames[provider], url ?? ""),
    `## ${copy.headings.changed}`,
    `### ${copy.headings.ids}`,
    list(patch.ids.map((edit) => `\`${edit.reason}\`: \`${from}\` to \`${to}\``)),
    `### ${copy.headings.parameters}`,
    list(patch.parameters.map((edit) => `\`${edit.file}\`: ${edit.reason}`)),
    `### ${copy.headings.prompts}`,
    list(patch.prompts.map((edit) => `\`${edit.file}\`: ${edit.reason} (${edit.caseIds.join(", ")})`)),
    `## ${copy.headings.evidence}`,
    copy.counts(cases.length, cases.length - generated, generated),
    copy.verdicts(counts),
    "| Case | Call site | Origin | Baseline | Verdict | Note |\n| --- | --- | --- | --- | --- | --- |\n" + evidence.join("\n"),
    ...open.map((result) => written(result)),
    `## ${copy.headings.unchecked}`,
    list([
      ...others.map(([model, found = []]) =>
        copy.alsoDying(model, found.map(({ file, line }) => `\`${file}:${line}\``).join(", "), statusWords[found[0]?.status ?? "unknown"].toLowerCase()),
      ),
      ...unchecked.map(({ source, reason }) => `\`${source.file}:${source.line}\`: ${reason}`),
      ...(skipped.length ? [copy.skipped(skipped.length, skipped[0]?.note ?? "")] : []),
      ...(stopped ? [stopped] : []),
    ]),
    `## ${copy.headings.baseline}`,
    copy.baseline(`${folder}/baseline/${from}/`, after.filter((result) => result.old).length),
    `## ${copy.headings.trace}`,
    `${traceUrl}`,
    copy.scanned(commit.slice(0, 7)),
  ].join("\n\n");
}

function written(result: CaseResult): string {
  return [
    `<details><summary>${result.caseId}: ${verdictWords[result.verdict]}. ${cell(clip(result.note, 120))}</summary>`,
    `**${copy.oldAnswer}**`,
    quote(clip(result.old ? readable(result.old) : copy.none, 1500)),
    `**${copy.newAnswer}**`,
    quote(clip(result.next ? (result.next.error?.message ?? readable(result.next)) : copy.none, 1500)),
    "</details>",
  ].join("\n\n");
}

export function legateeFiles(migration: Migration, runId: string, body: string): Record<string, string> {
  const { from, to, provider, cases, after } = migration;
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const answers = after.flatMap((result) => {
    const replay = cases.find(({ id }) => id === result.caseId);
    if (!replay || !result.old) return [];
    const { answeredBy, at, requestId, text, toolCalls } = result.old;
    const { hash, origin, source, messages, tools, responseFormat, params } = replay;
    return [
      [
        `${folder}/baseline/${from}/${replay.id}.json`,
        json({ hash, origin, source, request: { messages, tools, responseFormat, params }, answer: { answeredBy, at, requestId, text, toolCalls } }),
      ] as const,
    ];
  });
  return {
    ...Object.fromEntries(answers),
    [`${folder}/report.md`]: `${body}\n`,
    [`${folder}/legatee.json`]: json({
      run: runId,
      provider,
      from,
      to,
      shutdown: shutdownOf(migration).date,
      cases: Object.fromEntries(cases.map((replay) => [replay.id, replay.hash])),
    }),
  };
}

export async function openMigrationPullRequest(migration: Migration, runId: string, siteUrl: string, trace: Trace): Promise<PullRequestRef> {
  const { from, to, patch } = migration;
  const body = migrationBody(migration, `${siteUrl}/runs/${runId}`);
  const paths = [...new Set([...patch.ids, ...patch.parameters, ...patch.prompts].map((edit) => edit.file))];
  return openPullRequest(
    {
      repo: migration.fork ?? migration.repo,
      branch: `legatee/${from}-to-${to}-${runId}`,
      title: migrationTitle(migration),
      commitMessage: `Move ${from} to ${to}`,
      body,
      files: async (read) => {
        const current = Object.fromEntries(
          await Promise.all(
            paths.map(async (path) => {
              const text = await read(path);
              if (text === null) throw new PullRequestError("refused", `${path} is no longer in the repo.`);
              return [path, text] as const;
            }),
          ),
        );
        const { files, refusals } = applyPatch(current, patch, from, to);
        for (const refusal of refusals) trace.guardrail(refusal);
        if (refusals[0]) throw new PullRequestError("refused", refusals[0].reason);
        const over = overBudget(diffOf(current, files));
        if (over) {
          trace.guardrail({ rule: "diff_budget", subject: from, reason: over });
          throw new PullRequestError("refused", over);
        }
        return { ...files, ...legateeFiles(migration, runId, body) };
      },
    },
    trace,
  );
}
