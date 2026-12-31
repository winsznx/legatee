"use client";

import { useState } from "react";
import { site } from "@/content/copy";
import { Typed } from "./marks";

export interface RowsTableProps {
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
  first: number;
  typedFrom?: number;
}

export function RowsTable({ caption, columns, rows, first, typedFrom = 1 }: RowsTableProps) {
  const [all, setAll] = useState(rows.length <= first);
  return (
    <>
      <table className="ledger ledger-stack">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, all ? undefined : first).map((row, index) => (
            <tr key={index}>
              {row.map((cell, at) => (
                <td key={at} data-label={columns[at]}>
                  {at >= typedFrom ? <Typed>{cell}</Typed> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!all && (
        <button type="button" className="press press-quiet mt-4" onClick={() => setAll(true)}>
          {site.showAll(rows.length)}
        </button>
      )}
    </>
  );
}
