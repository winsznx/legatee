import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Inline } from "@/components/inline";
import { Page, Section } from "@/components/page";
import { TraitHead } from "@/components/trait-head";
import { memory as copy, run as runCopy } from "@/content/copy";
import { longDate, providerNames, stamp } from "@/lib/format";
import { loadSchedules } from "@/lib/schedule/load";
import type { MemoryEvent } from "@/lib/schemas/run";
import { memoryEvents } from "@/lib/traits";

export const metadata: Metadata = { title: copy.title };

type Shown = MemoryEvent & { runId: string; at: string };

function Moments({ title, events, empty }: { title: string; events: readonly Shown[]; empty: string }) {
  return (
    <div className="min-w-0">
      <h3>{title}</h3>
      {events.length === 0 && <p className="mt-2 text-faded">{empty}</p>}
      <ul className="mt-2">
        {events.slice(0, 4).map((event) => (
          <li key={`${event.runId}${event.at}${event.detail}`} className="border-b border-rule py-2">
            <Inline text={event.detail} /> <Link href={`/runs/${event.runId}`}>{runCopy.title(event.runId)}</Link>, <span className="typed">{stamp(event.at)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function MemoryPage() {
  await connection();
  const [{ value, replayedAt }, schedules] = await Promise.all([memoryEvents(), loadSchedules()]);
  const moved = Object.entries(Object.groupBy(schedules.changes.filter((change) => change.change === "date"), (change) => change.provider));
  return (
    <Page>
      <TraitHead title={copy.title} line={copy.intro} replayedAt={replayedAt} />
      {(["snapshots", "baseline", "rejected_params"] as const).map((store) => {
        const mine = value.events.filter((event) => event.store === store);
        return (
          <Section key={store} title={copy.stores[store]}>
            <p className="mb-4 max-w-3xl">{copy.holds[store]}</p>
            {store === "snapshots" && schedules.since && moved.map(([provider, dates]) => <p key={provider}>{copy.movedDates(providerNames[provider as keyof typeof providerNames], dates.length, stamp(schedules.since ?? ""))}</p>)}
            {store === "rejected_params" && (
              <ul className="mb-4">
                {value.rules.map((rule) => (
                  <li key={`${rule.model}${rule.param}`} className="border-b border-rule py-2">
                    <Inline text={copy.learned(rule.model, rule.param, longDate(rule.learnedAt), new Set(mine.filter((event) => event.action === "read" && event.detail.includes(`\`${rule.param}\``)).map((event) => event.runId)).size)} /> <Link href={`/runs/${rule.runId}`}>{runCopy.title(rule.runId)}</Link>
                    <span className="typed block text-faded">{rule.message}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-8 md:grid-cols-2">
              <Moments title={copy.saved} empty={copy.notSaved} events={mine.filter((event) => event.action === "write")} />
              <Moments title={copy.used} empty={copy.notUsed} events={mine.filter((event) => event.action === "read")} />
            </div>
          </Section>
        );
      })}
    </Page>
  );
}
