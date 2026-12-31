"use client";

import { useState, type FormEvent } from "react";
import { scan as copy } from "@/content/copy";
import { duration, longDate, stamp, providerNames } from "@/lib/format";
import { firstToGo } from "@/lib/scan/first-to-go";
import type { LoadedRun } from "@/lib/run-access";
import { InventoryTable } from "./inventory-table";

interface Refusal {
  error: { code: string; message: string };
}

const chosenError = (code: string) => {
  if (code === "private") return copy.errors.private;
  if (code === "too_large") return copy.errors.tooLarge;
  return copy.errors.failed;
};

export function ScanForm({ chips }: { chips: readonly string[] }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<LoadedRun | null>(null);

  async function scan(target: string) {
    setBusy(true);
    setError(null);
    setWaiting(null);
    setLoaded(null);
    try {
      const response = await fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: target }) });
      if (!response.ok) {
        const refusal: Refusal = await response.json();
        setError(refusal.error.message);
        return;
      }
      const { id, running }: { id: string; running: number } = await response.json();
      if (running >= 3) setWaiting(copy.errors.busy(running));
      for (let done = false; !done; ) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        const poll = await fetch(`/api/runs/${id}`);
        if (!poll.ok) continue;
        const next: LoadedRun = await poll.json();
        setLoaded(next);
        if (next.document.events.length) setWaiting(null);
        done = next.document.run.status === "succeeded" || next.document.run.status === "failed";
        if (done && next.document.run.error) setError(chosenError(next.document.run.error));
      }
    } catch {
      setError(copy.errors.offline);
    } finally {
      setBusy(false);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void scan(url);
  };
  const steps = loaded?.document.events.flatMap((event) => (event.kind === "route" && event.data.message ? [event.data] : [])) ?? [];
  const summary = loaded?.document.run.summary;
  const inventory = summary?.kind === "scan" ? summary.inventory : null;
  const first = inventory && firstToGo(inventory.findings);

  return (
    <>
      <form onSubmit={submit} className="mt-6 flex max-w-3xl flex-col gap-3 sm:flex-row">
        <label htmlFor="repo" className="sr-only">
          {copy.inputLabel}
        </label>
        <input id="repo" className="field" value={url} onChange={(event) => setUrl(event.target.value)} placeholder={copy.placeholder} autoComplete="off" autoCapitalize="none" spellCheck={false} inputMode="url" />
        <button className="press" disabled={busy}>
          {busy ? copy.scanning : copy.submit}
        </button>
      </form>
      <p className="mt-3 text-faded">{copy.note}</p>
      <ul className="mt-3 flex flex-wrap gap-x-5">
        {chips.map((repo) => (
          <li key={repo}>
            <button
              type="button"
              disabled={busy}
              className="typed py-2 underline underline-offset-4 disabled:opacity-60"
              onClick={() => {
                const full = `https://github.com/${repo}`;
                setUrl(full);
                void scan(full);
              }}
            >
              {repo}
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="mt-6">
        {waiting && <p>{waiting}</p>}
        <ol className="max-w-3xl">
          {steps.map((step) => (
            <li key={step.step} className="flex items-baseline justify-between gap-4 border-b border-rule py-2">
              <span>{step.message}</span>
              {step.durationMs !== null && <span className="typed shrink-0 text-faded">{duration(step.durationMs)}</span>}
            </li>
          ))}
        </ol>
        {error && (
          <p role="alert" className="mt-4 text-lg text-oxblood">
            {error} {error === copy.errors.private && <a href="/connect">{copy.connect}</a>}
          </p>
        )}
      </div>
      {inventory && (
        <section aria-label={copy.result} className="mt-10">
          {inventory.snapshots
            .filter((snapshot) => snapshot.problem)
            .map((snapshot) => (
              <p key={snapshot.provider} className="mb-3 text-oxblood">
                {copy.errors.scheduleUnreachable(providerNames[snapshot.provider], stamp(snapshot.fetchedAt))}
              </p>
            ))}
          {first && <h2 className="mb-5">{copy.firstToGo(first.modelId, longDate(first.date), first.days)}</h2>}
          {inventory.findings.length ? (
            <InventoryTable
              inventory={inventory}
              action={(finding) =>
                finding.status === "no_successor" && (
                  <a href={`/app/${inventory.repo}`} className="press press-quiet mt-2">
                    {copy.trainHeir}
                  </a>
                )
              }
            />
          ) : (
            <p className="text-xl">{copy.errors.none(inventory.filesRead)}</p>
          )}
          <p className="mt-6 flex flex-wrap items-center gap-4">
            <a href="/connect" className="press">
              {copy.connect}
            </a>
            <a className="press press-quiet" download={`${inventory.repo.replace("/", "-")}-inventory.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(inventory, null, 2))}`}>
              {copy.download}
            </a>
            <a href={`/runs/${loaded?.document.run.id}`}>{copy.openTrace}</a>
          </p>
        </section>
      )}
    </>
  );
}
