import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Inline } from "@/components/inline";
import { Page, Section } from "@/components/page";
import { TraitHead } from "@/components/trait-head";
import { guardrails as copy, run as runCopy, site } from "@/content/copy";
import { stamp } from "@/lib/format";
import { GuardrailRule } from "@/lib/schemas/run";
import { guardrailEvents } from "@/lib/traits";

export const metadata: Metadata = { title: copy.title };

export default async function GuardrailsPage() {
  await connection();
  const { value, replayedAt } = await guardrailEvents();
  const counts = new Map(value.counts.map(({ name, count }) => [name, count]));
  return (
    <Page>
      <TraitHead title={copy.title} line={copy.totals(value.writes.branches, value.writes.pushes)} replayedAt={replayedAt} />
      <p className="mt-3 max-w-3xl text-faded">{copy.scripted}</p>
      {GuardrailRule.options.map((rule) => {
        const events = value.events.filter((event) => event.rule === rule).slice(0, 5);
        return (
          <Section key={rule} title={runCopy.guardrails.rules[rule]} id={rule}>
            <div className="grid gap-x-10 gap-y-3 md:grid-cols-[1fr_1.4fr]">
              <p>
                {copy.rules[rule]} <span className="typed block text-faded">{(counts.get(rule) ?? 0).toLocaleString("en-US")}</span>
              </p>
              <ul>
                {events.length === 0 && (
                  <li className="text-faded">
                    {copy.never} <a href={`${site.repo}/tree/main/tests/guard`}>{copy.tests}</a>
                  </li>
                )}
                {events.map((event, index) => (
                  <li key={index} className="border-b border-rule py-2">
                    <Inline text={event.reason} /> <span className="typed text-faded">{event.runId === "visitors" ? stamp(event.at) : <Link href={`/runs/${event.runId}`}>{stamp(event.at)}</Link>}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Section>
        );
      })}
    </Page>
  );
}
