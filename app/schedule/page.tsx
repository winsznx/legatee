import type { Metadata } from "next";
import { connection } from "next/server";
import { Label } from "@/components/marks";
import { Page } from "@/components/page";
import { ScheduleLists, type ProviderList } from "@/components/schedule-lists";
import { schedule as copy } from "@/content/copy";
import { longDate, providerNames, stamp } from "@/lib/format";
import { loadSchedules } from "@/lib/schedule/load";

export const metadata: Metadata = { title: copy.title };

export default async function SchedulePage() {
  await connection();
  const { lists, changes, since, replayed } = await loadSchedules();
  const shown: ProviderList[] = lists.map(({ snapshot, rows, problem }) => ({ provider: snapshot.provider, url: snapshot.url, fetchedAt: snapshot.fetchedAt, hash: snapshot.sha256.slice(0, 12), rows, problem }));
  return (
    <Page>
      <h1>{copy.title}</h1>
      {replayed && lists[0] && (
        <p className="mt-3">
          <Label kind="replayed">{stamp(lists[0].snapshot.fetchedAt)}</Label>
        </p>
      )}
      <section className="mt-8 max-w-4xl">
        <h2>{copy.changes}</h2>
        {changes.length === 0 ? (
          <p className="mt-3">{since ? copy.noChanges(stamp(since)) : copy.firstRead}</p>
        ) : (
          <ul className="mt-3 border-t border-ink">
            {changes.map((change) => (
              <li key={`${change.modelId}${change.change}`} className="flex flex-wrap gap-x-5 border-b border-rule py-2">
                <span>{providerNames[change.provider]}</span>
                <span className="typed">{change.modelId}</span>
                <span>{copy.change(change.change, change.before && dateOr(change.before), change.after && dateOr(change.after))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ScheduleLists lists={shown} />
    </Page>
  );
}

const dateOr = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? longDate(value) : value);
