import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Page, Section } from "@/components/page";
import { TraitHead } from "@/components/trait-head";
import { run as runCopy, tools as copy } from "@/content/copy";
import { duration, stamp } from "@/lib/format";
import { ToolName } from "@/lib/schemas/run";
import { toolCalls } from "@/lib/traits";

export const metadata: Metadata = { title: copy.title };

export default async function ToolsPage() {
  await connection();
  const { value, replayedAt } = await toolCalls();
  const numbers = new Map(value.latencies.map((row) => [row.tool, row]));
  const { columns } = copy;
  return (
    <Page>
      <TraitHead title={copy.title} line={copy.intro} replayedAt={replayedAt} />
      <table className="ledger ledger-stack mt-10">
        <thead>
          <tr>
            {[columns.tool, columns.touches, columns.calls, columns.errors, columns.p50, columns.p95].map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ToolName.options.map((tool) => {
            const row = numbers.get(tool);
            return (
              <tr key={tool}>
                <td data-label={columns.tool} className="typed">
                  {tool}
                </td>
                <td data-label={columns.touches}>{copy.touches[tool]}</td>
                <td data-label={columns.calls} className="typed">
                  {row?.calls.toLocaleString("en-US") ?? 0}
                </td>
                <td data-label={columns.errors} className="typed">
                  {row?.errors ?? 0}
                </td>
                <td data-label={columns.p50} className="typed">
                  {row && duration(row.p50)}
                </td>
                <td data-label={columns.p95} className="typed">
                  {row && duration(row.p95)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Section title={copy.latest}>
        <table className="ledger ledger-stack">
          <thead>
            <tr>
              {[columns.tool, columns.duration, columns.status, columns.when, columns.run].map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {value.calls.map((call, index) => (
              <tr key={index}>
                <td data-label={columns.tool} className="typed">
                  {call.tool}
                </td>
                <td data-label={columns.duration} className="typed">
                  {duration(call.durationMs)}
                </td>
                <td data-label={columns.status} className={call.status === "error" ? "text-oxblood" : ""}>
                  {runCopy.tools[call.status]}
                </td>
                <td data-label={columns.when} className="typed">
                  {stamp(call.at)}
                </td>
                <td data-label={columns.run}>
                  <Link href={`/runs/${call.runId}`} className="typed">
                    {call.runId}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </Page>
  );
}
