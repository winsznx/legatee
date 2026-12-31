"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { repoApp as copy, scan } from "@/content/copy";

export function OpenPull({ path, body }: { path: string; body?: unknown }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function press() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
      if (response.ok) router.refresh();
      else setError((await response.json()).error.message);
    } catch {
      setError(scan.errors.offline);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className="press" onClick={press} disabled={busy}>
        {busy ? copy.opening : copy.openPullRequest}
      </button>
      <p className="mt-2 text-faded">{copy.nothingPushed}</p>
      {error && (
        <p role="alert" className="mt-3 text-oxblood">
          {error}
        </p>
      )}
    </div>
  );
}
