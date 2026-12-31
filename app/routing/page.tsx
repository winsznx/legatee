import type { Metadata } from "next";
import { connection } from "next/server";
import { Page, Section } from "@/components/page";
import { TraitHead } from "@/components/trait-head";
import { routing as copy } from "@/content/copy";
import { routingTable } from "@/lib/agents/router";
import { routingCounts } from "@/lib/traits";

export const metadata: Metadata = { title: copy.title };

function Counts({ rows }: { rows: readonly { name: string; count: number }[] }) {
  return (
    <ul className="border-t border-ink">
      {[...rows]
        .sort((a, b) => b.count - a.count)
        .map(({ name, count }) => (
          <li key={name} className="flex justify-between gap-4 border-b border-rule py-2">
            <span className="typed">{name}</span>
            <span className="typed">{count.toLocaleString("en-US")}</span>
          </li>
        ))}
    </ul>
  );
}

export default async function RoutingPage() {
  await connection();
  const { value, replayedAt } = await routingCounts();
  const total = value.models.reduce((sum, { count }) => sum + count, 0);
  const none = value.models.find(({ model }) => model === null)?.count ?? 0;
  return (
    <Page>
      <TraitHead title={copy.title} line={copy.intro} replayedAt={replayedAt} />
      {total > 0 && <p className="mt-3 text-xl">{copy.noModelShare(Math.round((none / total) * 100))}</p>}
      <table className="ledger ledger-stack mt-10">
        <thead>
          <tr>
            {Object.values(copy.columns).map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {routingTable.map((row) => (
            <tr key={row.agent}>
              <td data-label={copy.columns.agent}>{row.agent}</td>
              <td data-label={copy.columns.job}>{row.job}</td>
              <td data-label={copy.columns.model}>{row.model}</td>
              <td data-label={copy.columns.rule}>{row.rule}</td>
              <td data-label={copy.columns.fallback}>{row.fallback ?? copy.noFallback}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid gap-x-12 md:grid-cols-2">
        <Section title={copy.byAgent}>
          <Counts rows={value.agents} />
        </Section>
        <Section title={copy.byModel}>
          <Counts rows={value.models.map(({ model, count }) => ({ name: model ?? copy.noModel, count }))} />
        </Section>
      </div>
    </Page>
  );
}
