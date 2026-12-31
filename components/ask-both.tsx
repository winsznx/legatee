"use client";

import { useState, type FormEvent } from "react";
import { heir as copy } from "@/content/copy";
import { duration } from "@/lib/format";

interface Answer {
  text: string;
  error: string | null;
  latencyMs: number;
  answeredBy: string | null;
}
interface Reply {
  id: string;
  old: Answer | null;
  heir: Answer | null;
  same: boolean | null;
}

function Slip({ title, answer, empty, busy }: { title: string; answer: Answer | null; empty: string; busy: boolean }) {
  return (
    <div className="min-w-0 bg-sheet p-4">
      <p className="text-faded italic">{title}</p>
      <p className="typed mt-2 min-h-8 text-xl">{busy ? copy.tryIt.asking : (answer?.error ?? answer?.text ?? empty)}</p>
      <p className="typed text-faded">{!busy && answer && `${duration(answer.latencyMs)}`}</p>
    </div>
  );
}

export function AskBoth({ slug, samples, oldModel, oldAnswers, pace }: { slug: string; samples: readonly string[]; oldModel: string; oldAnswers: boolean; pace: { p50Ms: number; p95Ms: number } | null }) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setReply(null);
    try {
      const response = await fetch(`/api/heir/${slug}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input }) });
      const body = await response.json();
      if (response.ok) setReply(body);
      else setError(body.error.message);
    } catch {
      setError(copy.states.unreachable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ul className="flex flex-col items-start gap-1">
        {samples.map((sample) => (
          <li key={sample}>
            <button type="button" onClick={() => setInput(sample)} className="py-1.5 text-left underline underline-offset-4">
              {sample}
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={ask} className="mt-3 flex max-w-3xl flex-col gap-3 sm:flex-row">
        <label htmlFor="ask" className="sr-only">
          {copy.tryIt.label}
        </label>
        <input id="ask" className="field" value={input} onChange={(event) => setInput(event.target.value)} maxLength={1000} placeholder={copy.tryIt.label} />
        <button className="press shrink-0" disabled={busy || !input.trim()}>
          {oldAnswers ? copy.tryIt.ask : copy.tryIt.askHeir}
        </button>
      </form>
      <p className="mt-2 text-faded">{oldAnswers ? copy.tryIt.note : copy.tryIt.noteHeir}</p>
      <div aria-live="polite">
        {error && <p className="mt-4 text-oxblood">{error}</p>}
        {busy && pace && <p className="mt-4">{copy.tryIt.wait(duration(pace.p50Ms), duration(pace.p95Ms))}</p>}
        {(busy || reply) && (
          <div className="mt-5 grid max-w-4xl gap-4 sm:grid-cols-2">
            {oldAnswers && <Slip title={copy.tryIt.old(oldModel)} answer={reply?.old ?? null} empty={copy.states.resting} busy={busy} />}
            <Slip title={copy.tryIt.heir} answer={reply?.heir ?? null} empty={copy.states.unreachable} busy={busy} />
          </div>
        )}
        {reply && (
          <p className="mt-3">
            {reply.same !== null && (reply.same ? copy.tryIt.same : copy.tryIt.different)} <a href={`/runs/${reply.id}`}>{copy.openTrace}</a>
          </p>
        )}
      </div>
    </div>
  );
}
