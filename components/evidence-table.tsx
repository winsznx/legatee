"use client";

import { useState } from "react";
import { cases as copy } from "@/content/copy";
import { duration } from "@/lib/format";
import type { CaseResult, ProviderReply, ReplayCase } from "@/lib/schemas/replay";
import type { VerdictKind } from "@/lib/schemas/status";
import { Baseline, Label, Verdict } from "./marks";

const filters = ["all", "changed", "broken", "disputed"] as const satisfies readonly (VerdictKind | "all")[];

export type Row = { result: CaseResult; replay: Pick<ReplayCase, "id" | "origin" | "source" | "inputSource" | "checks" | "messages"> };

function Answer({ title, reply }: { title: string; reply: ProviderReply | null }) {
  return (
    <div className="min-w-0">
      <p className="text-faded italic">{title}</p>
      {reply ? (
        <>
          <p className="typed text-faded">
            {reply.answeredBy ?? reply.requested}, {duration(reply.latencyMs)}
            {reply.usage && <>, {copy.tokens(reply.usage.input, reply.usage.output)}</>}
          </p>
          <pre className="mt-1 max-h-80 overflow-auto bg-sheet p-3 text-[0.82rem] leading-snug whitespace-pre-wrap">
            {reply.error?.message ?? (reply.text || reply.toolCalls.map((call) => `${call.name}(${call.arguments})`).join("\n"))}
          </pre>
        </>
      ) : (
        <p>{copy.noAnswer}</p>
      )}
    </div>
  );
}

export function EvidenceTable({ rows, href }: { rows: readonly Row[]; href: string }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const shown = rows.filter(({ result }) => filter === "all" || result.verdict === filter);
  return (
    <>
      <div role="group" aria-label={copy.filterLabel} className="mb-2 flex flex-wrap gap-x-5">
        {filters.map((name) => (
          <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)} className={`border-b-2 py-2 ${filter === name ? "border-oxblood" : "border-transparent"}`}>
            {name === "all" ? copy.all : copy.filters[name]}{" "}
            <span className="typed text-faded">{name === "all" ? rows.length : rows.filter(({ result }) => result.verdict === name).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="border-t border-rule py-3 text-faded">{copy.noneInFilter}</p>}
      <ul className="border-t border-ink">
        {shown.map(({ result, replay }) => (
          <li key={result.caseId} className="border-b border-rule">
            <details>
              <summary className="grid gap-x-5 gap-y-1 py-3 sm:grid-cols-[7rem_1fr_auto]">
                <Verdict kind={result.verdict} />
                <span>
                  {result.note} <span className="text-faded">{copy.decidedBy(result.decidedBy)}</span>
                </span>
                <span className="flex flex-wrap items-baseline gap-x-3">
                  {replay.origin === "generated" ? <Label kind="generated" /> : <span>{copy.fromRepo}</span>}
                  <Baseline kind={result.baseline} />
                </span>
              </summary>
              <div className="pb-5">
                <p>
                  <span className="text-faded italic">{copy.callSite}</span>{" "}
                  <a href={`${href}/${replay.source.file}#L${replay.source.line}`} className="typed">
                    {replay.source.file}:{replay.source.line}
                  </a>
                  {replay.inputSource && (
                    <>
                      {" "}
                      <span className="text-faded italic">{copy.inputFrom}</span>{" "}
                      <a href={`${href}/${replay.inputSource.file}#L${replay.inputSource.line}`} className="typed">
                        {replay.inputSource.file}:{replay.inputSource.line}
                      </a>
                    </>
                  )}
                </p>
                <p>
                  <span className="text-faded italic">{copy.checks}</span> {replay.checks.map((check) => copy.checkNames[check]).join(", ")}
                </p>
                <details className="my-2">
                  <summary className="underline underline-offset-4">{copy.request}</summary>
                  <pre className="mt-1 max-h-80 overflow-auto bg-sheet p-3 text-[0.82rem] whitespace-pre-wrap">{replay.messages.map((message) => `${message.role}: ${message.content}`).join("\n\n")}</pre>
                </details>
                <div className="mt-3 grid gap-5 md:grid-cols-2">
                  <Answer title={copy.oldAnswer} reply={result.old} />
                  <Answer title={copy.newAnswer} reply={result.next} />
                </div>
                {result.judge.length > 0 && (
                  <ul className="mt-3">
                    {result.judge.map((opinion) => (
                      <li key={opinion.order}>{copy.judge(opinion.model, opinion.order === "old_first", opinion.meaning === "same", opinion.span)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
