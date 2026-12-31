"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { repoApp as copy, scan as scanCopy } from "@/content/copy";
import { providerNames } from "@/lib/format";
import type { LoadedRun } from "@/lib/run-access";
import type { HeirEstimate } from "@/lib/schemas/heir";
import type { Finding, Inventory } from "@/lib/schemas/scan";
import { InventoryTable } from "./inventory-table";

interface HeirKey {
  key: string;
  slug: string;
}

interface Failure {
  error: { message: string };
}

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const reply = await response.json();
  if (!response.ok) throw new Error((reply as Failure).error.message);
  return reply;
}

const text = (data: FormData, name: string) => String(data.get(name) ?? "").trim();
const fileText = async (data: FormData, name: string) => {
  const file = data.get(name);
  return file instanceof File && file.size ? file.text() : "";
};

interface Props {
  repo: string;
  inventory: Inventory | null;
  baseModels: readonly string[];
  servedBase: string;
}

export function ConnectedRepo({ repo, inventory, baseModels, servedBase }: Props) {
  const router = useRouter();
  const [found, setFound] = useState(inventory);
  const [scanning, setScanning] = useState(inventory === null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Finding | null>(null);
  const [heirKey, setHeirKey] = useState<HeirKey | null>(null);
  const [estimate, setEstimate] = useState<HeirEstimate | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  async function scan() {
    setScanning(true);
    setError(null);
    try {
      const { id } = await send<{ id: string }>("/api/scan", { url: `https://github.com/${repo}`, connected: true });
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const { document }: LoadedRun = await (await fetch(`/api/runs/${id}`)).json();
        const { status, summary } = document.run;
        if (status === "failed") throw new Error(scanCopy.errors.failed);
        if (status === "succeeded" && summary.kind === "scan") return setFound(summary.inventory);
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : scanCopy.errors.failed);
    } finally {
      setScanning(false);
    }
  }

  useEffect(() => {
    if (inventory || started.current) return;
    started.current = true;
    void scan();
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      if (form.status === "no_successor") {
        const request = {
          repo,
          model: form.modelId,
          training: await fileText(data, "training"),
          trainingFileId: text(data, "fileId") || undefined,
          heldOut: await fileText(data, "heldOut"),
          baseModel: text(data, "base"),
          letTrainerAdd: data.get("augment") === "on",
          capUsd: Number(text(data, "cap")),
          key: text(data, "key"),
        };
        if (estimate) setHeirKey(await send<HeirKey>("/api/heirs", { ...request, confirmed: true }));
        else setEstimate(await send<HeirEstimate>("/api/heirs", request));
      } else {
        const { id } = await send<{ id: string }>("/api/runs", {
          repo,
          provider: form.provider,
          from: form.modelId,
          to: text(data, "successor"),
          capUsd: Number(text(data, "cap")),
          maxIterations: Number(text(data, "iterations")),
          key: text(data, "key"),
        });
        router.push(`/app/${repo}/runs/${id}`);
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : scanCopy.errors.offline);
    } finally {
      setBusy(false);
    }
  }

  if (heirKey) {
    return (
      <div className="mt-8 max-w-3xl">
        <p className="text-lg">{copy.heirKey}</p>
        <p className="typed mt-3 bg-sheet p-4">{heirKey.key}</p>
        <a href={`/heir/${heirKey.slug}`} className="press mt-5">
          {copy.openHeir}
        </a>
      </div>
    );
  }

  const training = form?.status === "no_successor";
  const first = new Set<string>();
  return (
    <>
      <p className="mt-5">
        <button type="button" className="press press-quiet" onClick={scan} disabled={scanning}>
          {scanning ? scanCopy.scanning : copy.scanAgain}
        </button>
      </p>
      {error && (
        <p role="alert" className="mt-4 text-oxblood">
          {error}
        </p>
      )}
      {form && (
        <form key={form.modelId} onSubmit={submit} onChange={() => setEstimate(null)} className="mt-8 grid max-w-3xl gap-4 border-y border-ink py-6">
          <h2 className="break-words">
            {training ? copy.trainHeir : copy.migrate}: <span className="typed">{form.modelId}</span>
          </h2>
          {training ? (
            <>
              <Field label={copy.form.training} name="training" type="file" accept=".jsonl" />
              <Field label={copy.form.fileId} name="fileId" placeholder="file-" />
              <Field label={copy.form.heldOut} name="heldOut" type="file" accept=".jsonl" note={copy.form.heldOutNote} />
              <label className="grid gap-1">
                {copy.form.base}
                <select name="base" className="field" defaultValue={servedBase}>
                  {baseModels.map((model) => (
                    <option key={model} disabled={model !== servedBase}>
                      {model === servedBase ? model : copy.form.notServed(model)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="augment" className="size-5 accent-oxblood" />
                {copy.form.augment}
              </label>
              <p>{copy.form.estimate}</p>
            </>
          ) : (
            <>
              <Field label={copy.form.successor} name="successor" defaultValue={form.replacements[0] ?? form.reroute?.target ?? ""} required />
              <Field label={copy.form.iterationCap} name="iterations" type="number" min={1} max={8} defaultValue={4} required />
            </>
          )}
          <Field label={copy.form.spendCap} name="cap" type="number" min={0.05} max={50} step={0.05} defaultValue={1} required />
          <Field label={copy.form.keyFor(providerNames[form.provider])} name="key" type="password" autoComplete="off" note={copy.form.providerKeyNote} required />
          {training && estimate && (
            <p role="status" className="border-l-4 border-oxblood pl-4">
              {copy.form.estimated(estimate)}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button className="press" disabled={busy}>
              {busy ? copy.starting : training ? (estimate ? copy.trainHeir : copy.form.seeEstimate) : copy.migrate}
            </button>
            <button type="button" className="press press-quiet" onClick={() => setForm(null)}>
              {copy.cancel}
            </button>
          </div>
        </form>
      )}
      {found && (
        <div className="mt-8">
          <InventoryTable
            inventory={found}
            action={(finding) => {
              if (!["dying", "rerouted", "retired", "no_successor"].includes(finding.status) || first.has(finding.modelId)) return null;
              first.add(finding.modelId);
              return (
                <button type="button" className="press press-quiet mt-2" onClick={() => {
                    setEstimate(null);
                    setForm(finding);
                  }}>
                  {finding.status === "no_successor" ? copy.trainHeir : copy.migrate}
                </button>
              );
            }}
          />
        </div>
      )}
    </>
  );
}

function Field({ label, note, ...input }: { label: string; note?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="grid gap-1">
      {label}
      <input className="field" {...input} />
      {note && <span className="text-faded">{note}</span>}
    </label>
  );
}
