"use client";

import { useEffect, useState } from "react";
import { run as copy, site } from "@/content/copy";
import { duration, stamp, usd } from "@/lib/format";
import type { LoadedRun } from "@/lib/run-access";
import { runSections } from "@/lib/trace/sections";
import { Inline } from "./inline";
import { Icon, Label } from "./marks";

type Tab = keyof typeof copy.tabs;
const tabs = Object.keys(copy.tabs) as Tab[];
const firstShown = 25;
const live = new Set(["queued", "running", "waiting"]);

function Json({ value }: { value: unknown }) {
  return <pre className="mt-2 max-h-96 overflow-auto bg-sheet p-3 text-[0.82rem] leading-snug whitespace-pre-wrap">{JSON.stringify(value, null, 2)}</pre>;
}

export function RunTabs({ initial }: { initial: LoadedRun }) {
  const [loaded, setLoaded] = useState(initial);
  const [tab, setTab] = useState<Tab>("routing");
  const [all, setAll] = useState(false);
  const shown = all ? Number.POSITIVE_INFINITY : firstShown;
  const { run } = loaded.document;
  const going = live.has(run.status);

  useEffect(() => {
    if (!going) return;
    const timer = setInterval(async () => {
      const response = await fetch(`/api/runs/${run.id}`).catch(() => null);
      if (response?.ok) setLoaded(await response.json());
    }, 3000);
    return () => clearInterval(timer);
  }, [going, run.id]);

  const sections = runSections(loaded.document);
  const counts: Record<Tab, number> = {
    routing: sections.routing.length,
    records: Object.values(sections.records).flat().length,
    memory: sections.memory.length,
    tools: sections.tools.length,
    guardrails: sections.guardrails.length,
  };
  const failing = run.status === "failed" ? sections.tools.findLast((call) => call.status === "error") : null;

  return (
    <>
      <dl className="mt-6 grid max-w-4xl grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-5">
        {[
          [copy.header.what, copy.kinds[run.kind]],
          [copy.header.state, copy.statuses[run.status]],
          [copy.header.started, stamp(run.startedAt)],
          [copy.header.took, run.finishedAt ? duration(Date.parse(run.finishedAt) - Date.parse(run.startedAt)) : copy.stillGoing],
          [copy.header.cost, usd(run.costUsd)],
        ].map(([term, value]) => (
          <div key={term}>
            <dt className="text-faded italic">{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {loaded.replayed && (
        <p className="mt-4">
          <Label kind="replayed">{stamp(run.startedAt)}</Label>
        </p>
      )}
      {run.status === "failed" && (
        <div role="alert" className="mt-6 max-w-4xl border-y border-oxblood py-3 text-oxblood">
          <p>{copy.failedAt(failing ? failing.tool : copy.kinds[run.kind])}</p>
          <p className="typed">{run.error}</p>
        </div>
      )}
      <div role="tablist" aria-label={copy.tabsLabel} className="mt-8 flex gap-x-5 overflow-x-auto border-b border-ink">
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`tab-${name}`}
            aria-selected={tab === name}
            aria-controls="panel"
            onClick={() => {
              setTab(name);
              setAll(false);
            }}
            className={`-mb-px border-b-4 py-2 whitespace-nowrap ${tab === name ? "border-oxblood" : "border-transparent"}`}
          >
            {copy.tabs[name]} <span className="typed text-faded">{counts[name]}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`} className="max-w-5xl py-5">
        {counts[tab] === 0 && <p className="text-faded">{going ? copy.waiting : copy.nothing[tab]}</p>}
        {tab === "routing" && (
          <ol>
            {sections.routing.slice(0, shown).map((step, index) => (
              <li key={index} className="grid gap-x-6 border-b border-rule py-3 md:grid-cols-[8rem_1fr_7rem]">
                <span className="italic">{step.agent}</span>
                <span>
                  <span className="block">
                    {step.step}
                    {step.model && (
                      <>
                        {" "}
                        <span className="typed">{step.model}</span>
                      </>
                    )}
                  </span>
                  {step.message && <span className="block">{step.message}</span>}
                  <span className="block text-faded">
                    {step.model ? "" : `${copy.routing.code} `}
                    {step.rule}
                  </span>
                </span>
                <span className="typed text-faded md:text-right">{step.durationMs === null ? stamp(step.at).slice(-9) : duration(step.durationMs)}</span>
              </li>
            ))}
          </ol>
        )}
        {tab === "records" &&
          Object.entries(sections.records).map(([type, items]) => (
            <details key={type} className="border-b border-rule py-3">
              <summary>
                {type} <span className="typed text-faded">{items.length}</span>
              </summary>
              <a href={`/records#${type}`} className="mt-2 inline-block">
                {copy.schema(type)}
              </a>
              {items.map((item, index) => (
                <details key={index} className="py-1 pl-4">
                  <summary className="typed">{copy.recordName(type, index + 1)}</summary>
                  <Json value={item} />
                </details>
              ))}
            </details>
          ))}
        {tab === "memory" && (
          <ul>
            {sections.memory.slice(0, shown).map((event, index) => (
              <li key={index} className="grid gap-x-6 border-b border-rule py-3 md:grid-cols-[8rem_1fr]">
                <span className="italic">{copy.memory.actions[event.action]}</span>
                <span>
                  <Inline text={event.detail} />
                  {event.fromRun && event.fromRun !== run.id && (
                    <>
                      {" "}
                      <a href={`/runs/${event.fromRun}`}>{copy.memory.from(event.fromRun)}</a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab === "tools" && (
          <ol>
            {sections.tools.slice(0, shown).map((call, index) => (
              <li key={index} className="border-b border-rule py-1">
                <details>
                  <summary className="grid grid-cols-[1fr_auto] gap-x-4 py-2 md:grid-cols-[11rem_1fr_5rem_5rem]">
                    <span className="typed">{call.tool}</span>
                    <span className="order-last col-span-2 truncate text-faded md:order-none md:col-span-1">{call.preview}</span>
                    <span className="typed text-right">{duration(call.durationMs)}</span>
                    <span className={`max-md:hidden ${call.status === "error" ? "text-oxblood" : ""}`}>
                      <Icon name={call.status === "error" ? "cross" : "tick"} /> {copy.tools[call.status]}
                    </span>
                  </summary>
                  <Json value={call} />
                </details>
              </li>
            ))}
          </ol>
        )}
        {tab === "guardrails" && (
          <ul>
            {sections.guardrails.slice(0, shown).map((event, index) => (
              <li key={index} className="grid gap-x-6 border-b border-rule py-3 md:grid-cols-[14rem_1fr]">
                <span className="italic">{copy.guardrails.rules[event.rule]}</span>
                <span>
                  <Inline text={event.reason} />
                </span>
              </li>
            ))}
          </ul>
        )}
        {tab !== "records" && !all && counts[tab] > firstShown && (
          <button type="button" className="press press-quiet mt-5" onClick={() => setAll(true)}>
            {site.showAll(counts[tab])}
          </button>
        )}
      </div>
      <p>
        <a href={`/runs/${run.id}.json`}>{copy.json}</a>
      </p>
    </>
  );
}
