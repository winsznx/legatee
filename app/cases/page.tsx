import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Label, Status } from "@/components/marks";
import { Page } from "@/components/page";
import { cases as copy } from "@/content/copy";
import { caseRun } from "@/lib/case-runs";
import { caseDefinitions } from "@/lib/cases";
import { stamp } from "@/lib/format";
import { countByStatus } from "@/lib/scan/inventory";
import { StatusKind } from "@/lib/schemas/status";

export const metadata: Metadata = { title: copy.title };

export default async function CasesPage() {
  await connection();
  const found = await Promise.all(caseDefinitions.map(async (definition) => ({ definition, saved: await caseRun(definition.slug) })));
  return (
    <Page>
      <h1>{copy.title}</h1>
      <p className="mt-4 max-w-2xl text-xl">{copy.intro}</p>
      <ul className="mt-10 border-t border-ink">
        {found.map(({ definition, saved }) => {
          const counts = saved && countByStatus(saved.migration.inventory.findings);
          return (
            <li key={definition.slug} className="grid gap-x-10 gap-y-2 border-b border-rule py-6 md:grid-cols-[1fr_16rem]">
              <div>
                <h2>
                  <Link href={`/cases/${definition.slug}`}>{definition.upstream}</Link>
                </h2>
                <p className="typed mt-1">{copy.pair(definition.pair.from, definition.pair.to)}</p>
                {saved && (
                  <p className="mt-2 text-faded">
                    {copy.scannedAt(definition.licence)} <span className="typed">{saved.migration.inventory.commit.slice(0, 7)}</span>, {stamp(saved.run.startedAt)}{" "}
                    {saved.replayed && <Label kind="replayed" />}
                  </p>
                )}
                {saved?.migration.pull && (
                  <p className="mt-2">
                    <a href={saved.migration.pull.url}>{copy.pullLink(saved.migration.pull.repo, saved.migration.pull.number)}</a>
                  </p>
                )}
              </div>
              {counts && (
                <ul>
                  {StatusKind.options
                    .filter((kind) => counts[kind])
                    .map((kind) => (
                      <li key={kind} className="flex justify-between">
                        <Status kind={kind} />
                        <span className="typed">{counts[kind]}</span>
                      </li>
                    ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
