import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskBoth } from "@/components/ask-both";
import { CopyBlock } from "@/components/copy-block";
import { Label } from "@/components/marks";
import { Page, Section } from "@/components/page";
import { Refresh } from "@/components/refresh";
import { RowsTable } from "@/components/rows-table";
import { Stamp } from "@/components/stamp";
import { TrainingRows } from "@/components/training-rows";
import { readSession } from "@/lib/auth/session";
import { heir as copy } from "@/content/copy";
import { duration, longDate, stamp } from "@/lib/format";
import { loadHeir } from "@/lib/heir/load";
import { standInRivals } from "@/lib/heir/rivals";
import { countParity, missesOf } from "@/lib/heir/parity";
import { trainingRows } from "@/lib/heir/training-rows";
import { siteUrl } from "@/lib/site";
import { shadowAgreement } from "@/lib/store/queries";

export async function generateMetadata({ params }: PageProps<"/heir/[slug]">): Promise<Metadata> {
  const found = await loadHeir((await params).slug);
  return { title: found ? copy.pageTitle(found.heir.name) : copy.title };
}

export default async function HeirPage({ params }: PageProps<"/heir/[slug]">) {
  const { slug } = await params;
  const found = await loadHeir(slug);
  if (!found) notFound();
  const { heir, replayed, owner } = found;
  const { testament, training, trainer, timeline, parity, serving, pull, state } = heir;
  const [rows, shadow] = await Promise.all([training ? trainingRows(heir).catch(() => []) : [], shadowAgreement(slug).catch(() => null)]);
  const rivals = heir.standIn && parity.length > 0 ? await standInRivals(testament) : null;
  const intents = new Set(testament.map((row) => row.label?.toLowerCase()));
  const strays = heir.standIn ? parity.filter((row) => !intents.has(row.heir.toLowerCase())).length : 0;
  const mine = owner !== null && owner === (await readSession())?.login;
  const counts = countParity(parity);
  const misses = missesOf(parity);
  const complete = parity.length === testament.length && parity.length > 0;
  const today = new Date().toISOString().slice(0, 10);
  const oldAnswers = today < heir.shutdown;
  const recordedOn = testament[0]?.recordedAt ?? null;
  const moving = !["ready", "failed"].includes(state);
  const byCheck = Object.entries(Object.groupBy(misses, (miss) => miss.failedCheck ?? "")).map(([check, items]) => [check, items?.length ?? 0] as const);
  const curl = `curl ${siteUrl()}/heir/${slug}/v1/chat/completions \\\n  -H "Authorization: Bearer $LEGATEE_HEIR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ model: slug, messages: [{ role: "user", content: heir.samples[0] ?? "" }] }).replace(/'/g, "'\\''")}'`;

  return (
    <Page>
      {moving && <Refresh seconds={10} />}
      <p className="max-w-3xl border-y border-oxblood py-3 text-oxblood">{heir.standIn ? copy.standIn : copy.realFineTune}</p>
      <div className="mt-8 grid items-end gap-8 lg:grid-cols-[1fr_auto]">
        <div>
          <h1>{copy.pageTitle(heir.name)}</h1>
          <p className="mt-4 max-w-2xl text-lg">{copy.clock(heir.oldModel, longDate(heir.shutdown), longDate(heir.fineTuningClosed))}</p>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-4">
            {replayed && recordedOn && <Label kind="replayed">{stamp(serving?.measuredAt ?? recordedOn)}</Label>}
            {heir.runId && <Link href={`/runs/${heir.runId}`}>{copy.openTrace}</Link>}
          </p>
        </div>
        {complete && <Stamp matched={counts.matched} total={counts.total} className="justify-self-center lg:justify-self-end" />}
      </div>
      {state === "failed" && (
        <div role="alert" className="mt-6 border-y border-oxblood py-3 text-oxblood">
          <p className="typed">{heir.error}</p>
          <p>{copy.states.failed}</p>
        </div>
      )}
      {state === "training" && trainer && <p className="mt-6 text-lg">{copy.states.training("Adaption", Math.max(0, Math.round((Date.now() - Date.parse(trainer.createdAt ?? new Date().toISOString())) / 60_000)))}</p>}
      {state !== "training" && moving && <p className="mt-6 text-lg">{copy.states.steps[state === "recording" || state === "loading" || state === "comparing" ? state : "recording"](parity.length, testament.length)}</p>}

      {heir.adapter && state === "ready" && (
        <Section title={copy.sections.tryIt} id="try">
          {!oldAnswers && recordedOn && (
            <p className="mb-4">
              <Label kind="recorded" /> {copy.states.oldModelGone(longDate(heir.shutdown), longDate(recordedOn))}
            </p>
          )}
          <AskBoth slug={slug} samples={heir.samples} oldModel={heir.oldModel} oldAnswers={oldAnswers} pace={serving && { p50Ms: serving.p50Ms, p95Ms: serving.p95Ms }} />
        </Section>
      )}

      {parity.length > 0 && (
        <Section title={copy.sections.comparison} id="misses">
          <p className="text-xl">{copy.comparison.matched(counts.matched, counts.total)}</p>
          {counts.oldRight !== null && counts.heirRight !== null && <p className="mt-2">{copy.comparison.againstLabels(counts.oldRight, counts.heirRight, counts.total)}</p>}
          {strays > 0 && <p className="mt-2">{copy.comparison.outOfList(strays)}</p>}
          {rivals && (
            <>
              <p className="mt-4 max-w-3xl">
                {copy.comparison.successor(rivals.successor.model, rivals.successor.matched, rivals.successor.right, rivals.successor.total, counts.matched)} <Label kind="recorded" />
              </p>
              <p className="mt-2 max-w-3xl">
                {copy.comparison.again(rivals.again.matched, rivals.again.total)} <Label kind="recorded" />
              </p>
            </>
          )}
          <ul className="mt-4">
            {byCheck.map(([check, count]) => (
              <li key={check}>{copy.comparison.byCheck(count, copy.checkNames[check] ?? check)}</li>
            ))}
          </ul>
          <h3 className="mt-6 mb-2">{copy.comparison.misses(misses.length, counts.total)}</h3>
          {misses.length > 0 && (
            <RowsTable
              caption={copy.comparison.misses(misses.length, counts.total)}
              columns={[copy.comparison.columns.input, copy.comparison.columns.old, copy.comparison.columns.heir, copy.comparison.columns.check]}
              rows={misses.map((miss) => [miss.input, miss.old, miss.heir, copy.checkNames[miss.failedCheck ?? ""] ?? ""])}
              first={misses.length}
            />
          )}
        </Section>
      )}

      {testament.length > 0 && recordedOn && (
        <Section title={copy.sections.testament}>
          <p className="mb-4 text-xl">
            {copy.testament.recorded(testament.length, longDate(recordedOn))} <Label kind="recorded" />
          </p>
          <RowsTable
            caption={copy.sections.testament}
            columns={Object.values(copy.testament.columns)}
            rows={testament.map((row) => [row.input, row.answer, stamp(row.recordedAt), row.sha256.slice(0, 16)])}
            first={6}
          />
          <p className="mt-4">
            <a href={`/api/heir/${slug}/testament`}>{copy.testament.download}</a>
          </p>
        </Section>
      )}

      {training && (
        <Section title={copy.sections.training}>
          <p className="text-xl">{copy.training.origins(training.origins.original, training.origins.distilled, training.origins.augmented)}</p>
          <dl className="mt-4 mb-6 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-1 sm:grid-cols-4">
            {[
              [copy.training.read, training.read],
              [copy.training.dropped.duplicates, training.dropped.duplicate],
              [copy.training.dropped.empty, training.dropped.empty],
              [copy.training.dropped.leaked, training.dropped.leaked],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="text-faded italic">{term}</dt>
                <dd className="typed">{value?.toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>
          {rows.length > 0 && <TrainingRows rows={rows} totals={training.origins} />}
        </Section>
      )}

      {trainer && (
        <Section title={copy.sections.run}>
          <dl className="grid max-w-4xl gap-x-8 gap-y-3 sm:grid-cols-2">
            {[
              [copy.run.trainerName, trainer.trainer],
              [copy.run.base, trainer.baseModel],
              [copy.run.id, trainer.runId],
              [copy.run.iterations, String(trainer.iterations)],
              ...(trainer.createdAt && trainer.completedAt ? [[copy.run.took, duration(Date.parse(trainer.completedAt) - Date.parse(trainer.createdAt))]] : []),
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="text-faded italic">{term}</dt>
                <dd className="typed">{value}</dd>
              </div>
            ))}
          </dl>
          <ol className="mt-5 max-w-2xl border-t border-ink">
            {timeline.map((entry) => (
              <li key={`${entry.at}${entry.status}`} className="flex justify-between gap-4 border-b border-rule py-2">
                <span>{copy.run.statuses[entry.status]}</span>
                <span className="typed text-faded">{stamp(entry.at)}</span>
              </li>
            ))}
          </ol>
          {trainer.winRate !== null && (
            <p className="mt-5 max-w-3xl">
              {copy.run.adaptionScore(trainer.winRate.toFixed(2))} {copy.run.ownComparison}
            </p>
          )}
        </Section>
      )}

      {heir.adapter && state === "ready" && (
        <Section title={copy.sections.serving}>
          <CopyBlock text={curl} />
          {mine && (
            <p className="mt-4">
              <a href={`/api/heir/${slug}/checkpoint`}>{copy.weights}</a>
            </p>
          )}
          <p className="mt-4">{copy.serving}</p>
          {serving && <p className="mt-1">{copy.servingNumbers(serving.rows, duration(serving.p50Ms), duration(serving.p95Ms), stamp(serving.measuredAt))}</p>}
        </Section>
      )}

      {state === "ready" && (
        <Section title={copy.sections.shadow}>
          <p className="max-w-3xl text-xl">{(pull || shadow?.pairs ? copy.shadow.until : copy.shadow.planned)(longDate(heir.shutdown))}</p>
          {shadow && shadow.pairs > 0 && <p className="mt-3">{copy.shadow.pairs(shadow.pairs, shadow.matched)}</p>}
        </Section>
      )}

      {pull && (
        <Section title={copy.sections.pull}>
          <p className="text-xl">
            <a href={pull.url}>
              {pull.repo} #{pull.number}
            </a>
          </p>
          <ul className="typed mt-3">
            {pull.files.map((file) => (
              <li key={file}>{file}</li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
