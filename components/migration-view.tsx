import Link from "next/link";
import type { ReactNode } from "react";
import { cases as copy, pullRequest } from "@/content/copy";
import type { CaseRun } from "@/lib/case-runs";
import { longDate, stamp } from "@/lib/format";
import { replacementIn } from "@/lib/replay/rejected";
import { countVerdicts } from "@/lib/replay/verdict";
import type { CaseResult, ReplayCase } from "@/lib/schemas/replay";
import { Diff } from "./diff";
import { EvidenceTable, type Row } from "./evidence-table";
import { Inline } from "./inline";
import { InventoryTable } from "./inventory-table";
import { Baseline, Label } from "./marks";
import { Page, Section } from "./page";

const rowsOf = (cases: readonly ReplayCase[], results: readonly CaseResult[]): Row[] =>
  results.flatMap((result) => {
    const replay = cases.find(({ id }) => id === result.caseId);
    if (!replay) return [];
    const { id, origin, source, inputSource, checks, messages } = replay;
    return [{ result, replay: { id, origin, source, inputSource, checks, messages } }];
  });

export function MigrationView({ migration, run, replayed, children }: CaseRun & { children?: ReactNode }) {
  const { inventory, from, to, cases, before, after, patch, pull, unchecked, stopped } = migration;
  const generated = cases.filter((replay) => replay.origin === "generated").length;
  const [then, now] = [countVerdicts(before), countVerdicts(after)];
  const retired = inventory.findings.find((finding) => finding.modelId === from && finding.status === "retired");
  const open = after.filter((result) => result.verdict !== "holds" && result.verdict !== "not_run");
  const href = `https://github.com/${migration.repo}/blob/${inventory.commit}`;

  return (
    <Page>
      <h1 className="break-words">{migration.repo}</h1>
      <p className="typed mt-3 text-lg">{copy.pair(from, to)}</p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <span className="typed">{inventory.commit.slice(0, 7)}</span>
        <Baseline kind={migration.baseline} />
        <span>{stamp(run.startedAt)}</span>
        {replayed && <Label kind="replayed" />}
        <Link href={`/runs/${run.id}`}>{copy.openTrace}</Link>
      </p>
      {retired?.date && <p className="mt-5 max-w-3xl text-oxblood">{copy.states.retired(from, longDate(retired.date))}</p>}

      <Section title={copy.sections.inventory}>
        <InventoryTable inventory={{ ...inventory, repo: migration.repo }} />
      </Section>

      <Section title={copy.sections.replay}>
        <p className="text-xl">{copy.replaySet(cases.length, cases.length - generated, generated)}</p>
      </Section>

      <Section title={copy.sections.evidence}>
        <p className="mb-4 text-xl">{copy.verdicts(then)}</p>
        <EvidenceTable rows={rowsOf(cases, before)} href={href} />
      </Section>

      <Section title={copy.sections.migration}>
        <div className="grid gap-8 lg:grid-cols-3">
          <div>
            <h3>{copy.migration.ids}</h3>
            <p className="mt-2">{copy.migration.moved(patch.ids.length)}</p>
          </div>
          <div>
            <h3>{copy.migration.parameters}</h3>
            {patch.parameters.length === 0 && <p className="mt-2 text-faded">{copy.migration.noParameters}</p>}
            <ul className="mt-2">
              {Object.entries(Object.groupBy(patch.parameters, (edit) => edit.param)).map(([param, edits = []]) => {
                const renamed = replacementIn(edits[0]?.reason ?? "");
                return (
                  <li key={param}>
                    <Inline text={renamed ? copy.migration.renamed(to, param, renamed, edits.length) : copy.migration.rejected(to, param, edits.length)} />
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h3>{copy.migration.prompts}</h3>
            {patch.prompts.length === 0 && <p className="mt-2 text-faded">{copy.migration.noPrompts}</p>}
            <ul className="mt-2 space-y-2">
              {patch.prompts.map((edit, index) => (
                <li key={index}>
                  {edit.reason} <span className="typed text-faded">{edit.caseIds.join(", ")}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <details className="mt-6" open>
          <summary className="mb-2 underline underline-offset-4">{copy.migration.diff}</summary>
          <Diff text={migration.diff} />
        </details>
      </Section>

      <Section title={copy.sections.after}>
        <p className="mb-4 text-xl">{now.not_run === after.length ? copy.nothingRan : copy.after(now)}</p>
        {stopped && <p className="mb-4">{stopped}</p>}
        {open.length > 0 && <EvidenceTable rows={rowsOf(cases, open)} href={href} />}
        {unchecked.length > 0 && (
          <>
            <h3 className="mt-6">{pullRequest.headings.unchecked}</h3>
            <ul className="mt-2">
              {unchecked.map(({ source, reason }) => (
                <li key={`${source.file}:${source.line}`} className="border-b border-rule py-2">
                  <a href={`${href}/${source.file}#L${source.line}`} className="typed">
                    {source.file}:{source.line}
                  </a>{" "}
                  {reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      {pull && (
        <Section title={copy.sections.pull}>
          <p className="text-xl">
            <a href={pull.url}>{copy.pullLink(pull.repo, pull.number)}</a>
          </p>
          <p className="typed mt-2">{pull.branch}</p>
          <ul className="typed mt-3 columns-1 md:columns-2">
            {pull.files.map((file) => (
              <li key={file}>{file}</li>
            ))}
          </ul>
          <p className="mt-3">
            {copy.baselineFolder} <span className="typed">.legatee/baseline/{from}/</span>
          </p>
        </Section>
      )}

      {children}
    </Page>
  );
}
