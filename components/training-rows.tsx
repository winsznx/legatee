"use client";

import { useState } from "react";
import { heir as copy } from "@/content/copy";
import type { RowOrigin } from "@/lib/schemas/heir";
import { RowsTable } from "./rows-table";

export interface TrainingSample {
  input: string;
  answer: string;
  origin: RowOrigin;
}

const origins = ["original", "distilled", "augmented"] as const;

export function TrainingRows({ rows, totals }: { rows: readonly TrainingSample[]; totals: Record<RowOrigin, number> }) {
  const [origin, setOrigin] = useState<RowOrigin | null>(null);
  const shown = rows.filter((row) => !origin || row.origin === origin);
  return (
    <div>
      <div role="group" aria-label={copy.training.filter} className="mb-2 flex flex-wrap gap-x-5">
        {origins.map((name) => (
          <button key={name} type="button" aria-pressed={origin === name} onClick={() => setOrigin(origin === name ? null : name)} className={`border-b-2 py-2 ${origin === name ? "border-oxblood" : "border-transparent"}`}>
            {copy.training.originNames[name]} <span className="typed text-faded">{totals[name].toLocaleString("en-US")}</span>
          </button>
        ))}
      </div>
      {shown.length ? (
        <RowsTable key={origin} caption={copy.sections.training} columns={[copy.training.columns.input, copy.training.columns.answer, copy.training.columns.origin]} rows={shown.map((row) => [row.input, row.answer, copy.training.originNames[row.origin]])} first={5} />
      ) : (
        <p className="border-t border-rule py-3 text-faded">{copy.training.noneOfOrigin}</p>
      )}
    </div>
  );
}
