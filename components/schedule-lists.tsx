"use client";

import { useState } from "react";
import { schedule as copy, site } from "@/content/copy";
import { longDate, providerNames, stamp } from "@/lib/format";
import type { ScheduleRow } from "@/lib/schedule/load";
import type { Provider } from "@/lib/schemas/status";
import { Status, Typed } from "./marks";

export interface ProviderList {
  provider: Provider;
  url: string;
  fetchedAt: string;
  hash: string;
  rows: readonly ScheduleRow[];
  problem: "unreachable" | "changed_shape" | null;
}

const first = 12;
const within90 = ({ date, status }: ScheduleRow) => {
  const days = date ? (Date.parse(date) - Date.now()) / 86_400_000 : -1;
  return status === "dying" && days <= 90;
};

function Column({ list, soon }: { list: ProviderList; soon: boolean }) {
  const [all, setAll] = useState(false);
  const rows = soon ? list.rows.filter(within90) : list.rows;
  return (
    <section className="min-w-0">
      <h2>{providerNames[list.provider]}</h2>
      <p className="mt-1 text-[0.9rem] text-faded">
        {copy.fetchedAt(stamp(list.fetchedAt))} <a href={list.url}>{new URL(list.url).host}</a> <span className="typed">{list.hash}</span>
      </p>
      {list.problem && <p className="mt-2 text-oxblood">{copy.parseFailed(providerNames[list.provider], stamp(list.fetchedAt))}</p>}
      <ul className="mt-3 border-t border-ink">
        {rows.slice(0, all ? undefined : first).map((row) => (
          <li key={row.modelId} className="border-b border-rule py-2.5">
            <span className="flex flex-wrap items-baseline justify-between gap-x-4">
              <Typed>{row.modelId}</Typed>
              <Status kind={row.status} date={row.date} />
            </span>
            {row.status === "retired" && row.date && <span className="block text-[0.9rem] text-faded">{longDate(row.date)}</span>}
            {row.route && <span className="block text-[0.9rem]">{copy.route(row.route.target, row.route.since && longDate(row.route.since))}</span>}
            {row.seenAt && <span className="block text-[0.9rem] text-oxblood">{copy.seenLive(stamp(row.seenAt))}</span>}
            {!row.route && row.replacement && (
              <span className="block text-[0.9rem] text-faded">
                {copy.columns.replacement}: <Typed>{row.replacement}</Typed>
              </span>
            )}
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="mt-3">{copy.noneSoon}</p>}
      {!all && rows.length > first && (
        <button type="button" className="press press-quiet mt-4" onClick={() => setAll(true)}>
          {site.showAll(rows.length)}
        </button>
      )}
    </section>
  );
}

export function ScheduleLists({ lists }: { lists: readonly ProviderList[] }) {
  const [soon, setSoon] = useState(false);
  return (
    <>
      <label className="mt-10 flex min-h-11 w-fit items-center gap-3">
        <input type="checkbox" checked={soon} onChange={(event) => setSoon(event.target.checked)} className="size-5 accent-oxblood" />
        {copy.next90}
      </label>
      <div className="mt-4 grid gap-x-10 gap-y-12 lg:grid-cols-3">
        {lists.map((list) => (
          <Column key={`${list.provider}${soon}`} list={list} soon={soon} />
        ))}
      </div>
    </>
  );
}
