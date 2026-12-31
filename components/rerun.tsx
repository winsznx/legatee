"use client";

import { useState } from "react";
import { cases as copy } from "@/content/copy";
import { stamp } from "@/lib/format";
import type { LoadedRun } from "@/lib/run-access";
import type { ProviderReply } from "@/lib/schemas/replay";
import type { Run } from "@/lib/schemas/run";
import type { CaseResult } from "@/lib/schemas/replay";
import { Label, Verdict } from "./marks";

const text = (reply: ProviderReply | null) => reply?.error?.message ?? (reply?.text || reply?.toolCalls.map((call) => `${call.name}(${call.arguments})`).join("\n") || copy.noAnswer);

export function Rerun({ slug, saved, last }: { slug: string; saved: readonly CaseResult[]; last: Run | null }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [shown, setShown] = useState<{ run: Run; replayed: boolean } | null>(null);

  async function press() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/cases/${slug}/rerun`, { method: "POST" });
      const body: { id?: string; error?: { code: string; message: string } } = await response.json();
      if (!body.id) {
        setMessage(body.error?.code === "paused" && last ? copy.states.paused(stamp(last.startedAt)) : (body.error?.message ?? copy.states.resting));
        if (last) setShown({ run: last, replayed: true });
        return;
      }
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const poll = await fetch(`/api/runs/${body.id}`);
        if (!poll.ok) continue;
        const { document }: LoadedRun = await poll.json();
        if (document.run.status === "failed") {
          setMessage(`${document.run.error} ${copy.states.unchanged}`);
          return;
        }
        if (document.run.status === "succeeded") {
          setShown({ run: document.run, replayed: false });
          return;
        }
      }
    } catch {
      setMessage(copy.states.unchanged);
    } finally {
      setBusy(false);
    }
  }

  const results = shown?.run.summary.kind === "rerun" ? shown.run.summary.results : [];
  const refused = results.find((result) => result.next?.error)?.next;
  return (
    <div>
      <button type="button" className="press" onClick={press} disabled={busy}>
        {busy ? copy.rerunning : copy.rerun}
      </button>
      <p className="mt-2 text-faded">{copy.rerunNote}</p>
      <div aria-live="polite">
        {message && <p className="mt-4 text-oxblood">{message}</p>}
        {refused && (
          <p className="mt-4 text-oxblood">
            {refused.status}: {refused.error?.message} {copy.states.unchanged}
          </p>
        )}
        {shown && (
          <>
            <p className="mt-6">
              {shown.replayed && <Label kind="replayed" />} {stamp(shown.run.startedAt)} <a href={`/runs/${shown.run.id}`}>{copy.openTrace}</a>
            </p>
            <ul className="mt-2 border-t border-ink">
              {results.map((result) => {
                const before = saved.find((row) => row.caseId === result.caseId);
                return (
                  <li key={result.caseId} className="border-b border-rule py-3">
                    <p className="flex flex-wrap gap-x-6">
                      <span>
                        {shown.replayed ? copy.then : copy.now} <Verdict kind={result.verdict} />
                      </span>
                      {before && (
                        <span className="text-faded">
                          {copy.saved} <Verdict kind={before.verdict} />
                        </span>
                      )}
                    </p>
                    <p>{result.note}</p>
                    <div className="mt-2 grid gap-4 md:grid-cols-3">
                      {(
                        [
                          [shown.replayed ? copy.oldThen : copy.oldNow, result.old],
                          [shown.replayed ? copy.newThen : copy.newNow, result.next],
                          [copy.newSaved, before?.next ?? null],
                        ] as const
                      ).map(([title, reply]) => (
                        <div key={title} className="min-w-0">
                          <p className="text-faded italic">{title}</p>
                          <pre className="max-h-52 overflow-auto bg-sheet p-3 text-[0.82rem] whitespace-pre-wrap">{text(reply)}</pre>
                        </div>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
