import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Diff } from "@/components/diff";
import { EvidenceTable, type Row } from "@/components/evidence-table";
import { InventoryTable } from "@/components/inventory-table";
import { Baseline, Label } from "@/components/marks";
import { Page, Section } from "@/components/page";
import { Rerun } from "@/components/rerun";
import { cases as copy, pullRequest } from "@/content/copy";
import { caseRun, lastRerun } from "@/lib/case-runs";
import { caseBySlug } from "@/lib/cases";
import { longDate, stamp } from "@/lib/format";
import { serverKeys } from "@/lib/replay/ask";
import { countVerdicts } from "@/lib/replay/verdict";
import type { CaseResult, ReplayCase } from "@/lib/schemas/replay";

export async function generateMetadata({ params }: PageProps<"/cases/[slug]">): Promise<Metadata> {
  return { title: caseBySlug((await params).slug)?.upstream };
}

const rowsOf = (cases: readonly ReplayCase[], results: readonly CaseResult[]): Row[] =>
  results.flatMap((result) => {
    const replay = cases.find(({ id }) => id === result.caseId);
    if (!replay) return [];
    const { id, origin, source, inputSource, checks, messages } = replay;
    return [{ result, replay: { id, origin, source, inputSource, checks, messages } }];
  });

export default async function CasePage({ params }: PageProps<"/cases/[slug]">) {
  const { slug } = await params;
  const definition = caseBySlug(slug);
  if (!definition) notFound();
  const [found, last] = await Promise.all([caseRun(slug), lastRerun(slug)]);
  if (!found) {
    return (
      <Page>
        <h1>{definition.upstream}</h1>
        <p className="mt-6">{copy.notYet}</p>
      </Page>
    );
  }
  const { migration, run, replayed } = found;
  const { inventory, from, to, cases, before, after, patch, pull, unchecked, stopped } = migration;
  const generated = cases.filter((replay) => replay.origin === "generated").length;
  const [then, now] = [countVerdicts(before), countVerdicts(after)];
  const retired = inventory.findings.find((finding) => finding.modelId === from && finding.status === "retired");
  const open = after.filter((result) => result.verdict !== "holds" && result.verdict !== "not_run");
  const href = `https://github.com/${definition.upstream}/blob/${inventory.commit}`;
  const callable = Boolean(serverKeys()[migration.provider]);

  return (
    <Page>
      <h1 className="break-words">{definition.upstream}</h1>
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
        <InventoryTable inventory={{ ...inventory, repo: definition.upstream }} />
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
              {[...new Set(patch.parameters.map((edit) => edit.param))].map((param) => (
                <li key={param}>{copy.migration.rejected(to, param, patch.parameters.filter((edit) => edit.param === param).length)}</li>
              ))}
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
        <p className="mb-4 text-xl">{now.not_run === after.length ? copy.nothingRan : copy.after(now.holds, open.length)}</p>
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

      {callable && (
        <Section title={copy.sections.live}>
          <Rerun slug={slug} saved={after} last={last} />
        </Section>
      )}
    </Page>
  );
}
