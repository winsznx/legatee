import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { bySeverity } from "@/components/inventory-table";
import { Label, Status, Verdict } from "@/components/marks";
import { Stamp } from "@/components/stamp";
import { heir as heirCopy, home, labelWords, site } from "@/content/copy";
import { longDate, stamp } from "@/lib/format";
import { countParity, missesOf } from "@/lib/heir/parity";
import { loadHome } from "@/lib/home";
import { countVerdicts } from "@/lib/replay/verdict";

export const metadata: Metadata = { title: { absolute: `${site.name}. ${home.hero.claim}` } };

const screen = "relative flex min-h-svh flex-col justify-center px-5 py-10 lg:px-24";
const claimSize = "text-[clamp(2.15rem,1.35rem+3.6vw,4.7rem)] leading-[1.04]";

function Claim({ label, claim, line, children }: { label: string; claim: string; line: string; children?: ReactNode }) {
  return (
    <div>
      <p className="mb-3 text-oxblood italic">{label}</p>
      <h2 className={claimSize}>{claim}</h2>
      <p className="mt-4 max-w-xl text-[1.05rem] lg:text-xl">{line}</p>
      {children}
    </div>
  );
}

export default async function HomePage() {
  await connection();
  const { heir: found, inventory, pull, reroute, rerouteReplayed } = await loadHome();
  const heir = found?.heir;
  const parity = heir && heir.parity.length === heir.testament.length ? heir.parity : [];
  const counts = countParity(parity);
  const recorded = heir?.testament[0]?.recordedAt;
  const verdicts = pull && countVerdicts(pull.migration.after);

  return (
    <>
      <section className="foolscap gutter flex min-h-[calc(100svh-3.5rem)] flex-col justify-center gap-7 py-7 lg:gap-12">
        <div>
          <p className="mb-3 text-oxblood italic">{home.hero.label}</p>
          <h1 className="max-w-[17ch] text-[clamp(2.3rem,1.35rem+4.5vw,5.4rem)] leading-[1.02]">
            {home.hero.claim.split(/(fine-tune|January 14\.)/).map((part, index) => (index % 2 ? <span key={part} className="whitespace-nowrap">{part}</span> : part))}
          </h1>
          <p className="mt-4 max-w-2xl text-[1.05rem] lg:text-xl">{home.hero.line}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/heir/banking77" className="press">
              {home.hero.openHeir}
            </Link>
            <Link href="/scan" className="press press-quiet">
              {home.hero.scan}
            </Link>
            <span className="text-faded">{home.hero.noSignUp}</span>
          </div>
        </div>
        {heir && recorded && counts.total > 0 && (
          <div className="flex flex-col gap-4 border-t border-ink pt-5 sm:flex-row sm:items-center sm:gap-12">
            <Stamp matched={counts.matched} total={counts.total} className="self-start sm:self-center" />
            <div>
              <p className="flex flex-wrap items-baseline gap-2">
                {heir.standIn && <Label kind="stand_in" />}
                {found.replayed && <Label kind="replayed" />}
                <Link href="/heir/banking77#misses">{home.hero.misses(counts.total - counts.matched)}</Link>
              </p>
              <p className="mt-2">
                {home.hero.oldModel} <span className="typed">{heir.oldModel}</span>, {home.hero.recorded(longDate(recorded))}
              </p>
              <p>
                {home.hero.heir} <span className="typed">{heir.trainer?.baseModel}</span>, {home.hero.trainedOn}
              </p>
            </div>
          </div>
        )}
      </section>

      <section className={`${screen} gap-8 border-t border-ink bg-sheet lg:gap-14`}>
        <Claim {...home.testament}>{heir?.standIn && <p className="mt-3"><Label kind="stand_in" /></p>}</Claim>
        <ol>
          {heir?.testament.slice(0, 3).map((row) => (
            <li key={row.row} className="grid gap-x-8 border-b border-ink py-3 lg:grid-cols-[1fr_1fr_auto] lg:py-5">
              <span className="line-clamp-2 lg:text-xl">{row.input}</span>
              <span className="typed font-bold lg:text-xl">{row.answer}</span>
              <span className="typed text-faded">{stamp(row.recordedAt)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${screen} border-t border-ink`}>
        <div className="grid items-center gap-9 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
          <div className="order-2 lg:order-1">
            {parity.length > 0 && <p className="mb-3 lg:text-xl">{heirCopy.comparison.matched(counts.matched, counts.total)}</p>}
            <ul className="border-t-2 border-ink">
              {missesOf(parity)
                .slice(0, 2)
                .map((miss) => (
                  <li key={miss.row} className="border-b border-rule py-4">
                    <p className="line-clamp-2">{miss.input}</p>
                    <p className="mt-2 grid grid-cols-[4.5rem_1fr] text-[0.95rem]">
                      <span className="text-faded italic">{home.heir.old}</span>
                      <span className="typed">{miss.old}</span>
                      <span className="text-faded italic">{home.heir.new}</span>
                      <span className="typed text-oxblood">{miss.heir}</span>
                    </p>
                  </li>
                ))}
            </ul>
            {parity.length > 0 && (
              <p className="mt-3 flex flex-wrap items-baseline gap-3">
                {heir?.standIn && <Label kind="stand_in" />}
                <Link href="/heir/banking77#misses">{home.heir.all}</Link>
              </p>
            )}
          </div>
          <div className="order-1 lg:order-2">
            <Claim label={home.heir.label} claim={home.heir.claim} line={home.heir.line("Adaption")} />
          </div>
        </div>
      </section>

      <section className={`${screen} gap-7 border-t border-ink bg-sheet lg:gap-10`}>
        <Claim {...home.inventory} />
        {inventory && (
          <div>
            <p className="mb-2">
              <Link href="/cases/ask-py" className="typed">
                {inventory.migration.repo}
              </Link>{" "}
              {inventory.replayed && <Label kind="replayed" />}
            </p>
            <ul className="border-t border-ink lg:columns-2 lg:gap-16">
              {bySeverity(inventory.migration.inventory.findings)
                .slice(0, 6)
                .map((finding, index) => (
                  <li key={index} className={`flex break-inside-avoid flex-wrap items-baseline justify-between gap-x-4 border-b border-rule py-2 lg:py-3 ${index > 3 ? "max-lg:hidden" : ""}`}>
                    <span className="typed">{finding.modelId}</span>
                    <Status kind={finding.status} date={finding.date} />
                    <span className="typed basis-full text-[0.85em] text-faded">
                      {finding.file}:{finding.line}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </section>

      <section className={`${screen} gap-10 border-t border-ink bg-ink text-paper lg:gap-16`}>
        <dl className="typed">
          <dt className="font-serif text-lg italic">{home.reroute.asked}</dt>
          <dd className="text-[clamp(1.45rem,0.5rem+4.6vw,4.4rem)] leading-tight line-through decoration-1">{reroute.asked}</dd>
          <dt className="mt-4 font-serif text-lg italic">{home.reroute.answered}</dt>
          <dd className="text-[clamp(1.45rem,0.5rem+4.6vw,4.4rem)] leading-tight font-bold">{reroute.answeredBy}</dd>
          <dd className="mt-3 text-[0.9rem]">
            {stamp(reroute.at)}
            {reroute.requestId && <>, {home.reroute.request(reroute.requestId)}</>} {rerouteReplayed && <span className="border border-paper px-1.5">{labelWords.replayed}</span>}
          </dd>
        </dl>
        <div className="lg:self-end lg:text-right">
          <p className="mb-3 italic">{home.reroute.label}</p>
          <h2 className={claimSize}>{home.reroute.claim}</h2>
          <p className="mt-4 max-w-xl text-[1.05rem] lg:ml-auto lg:text-xl">{home.reroute.line}</p>
        </div>
      </section>

      <section className={`${screen} border-t border-ink`}>
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-20">
          <Claim {...home.pullRequest}>
            <div className="mt-6 flex flex-wrap gap-3 max-lg:hidden">
              <Link href="/scan" className="press">
                {home.pullRequest.scan}
              </Link>
              <Link href="/docs" className="press press-quiet">
                {home.pullRequest.docs}
              </Link>
            </div>
          </Claim>
          <div>
            {pull?.migration.pull && verdicts && (
              <div className="border border-ink bg-sheet p-4 lg:p-7">
                <p className="text-lg">
                  <a href={pull.migration.pull.url}>
                    {pull.migration.pull.repo} #{pull.migration.pull.number}
                  </a>{" "}
                  {pull.replayed && <Label kind="replayed" />}
                </p>
                <p className="typed mt-1">
                  {pull.migration.from} to {pull.migration.to}
                </p>
                <ul className="mt-4 border-t border-ink">
                  {(["holds", "changed", "broken", "disputed"] as const).map((kind) => (
                    <li key={kind} className="flex justify-between border-b border-rule py-1.5">
                      <Verdict kind={kind} />
                      <span className="typed">{verdicts[kind]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-3 lg:hidden">
              <Link href="/scan" className="press">
                {home.pullRequest.scan}
              </Link>
              <Link href="/docs" className="press press-quiet">
                {home.pullRequest.docs}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
