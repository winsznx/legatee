import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { z } from "zod";
import { Page, Section } from "@/components/page";
import { TraitHead } from "@/components/trait-head";
import { records as copy, site } from "@/content/copy";
import { recordSchemas } from "@/lib/schemas/registry";
import { RecordType } from "@/lib/schemas/run";
import { latestOf, recordSamples } from "@/lib/traits";

export const metadata: Metadata = { title: copy.title };

const Block = ({ value }: { value: unknown }) => <pre className="mt-2 max-h-96 overflow-auto bg-sheet p-3 text-[0.82rem] leading-snug whitespace-pre-wrap">{JSON.stringify(value, null, 2)}</pre>;

export default async function RecordsPage() {
  await connection();
  const [{ value: samples, replayedAt }, events] = await Promise.all([recordSamples(), latestOf()]);
  const found = new Map([...samples, ...events].map((sample) => [sample.type, sample]));
  return (
    <Page>
      <TraitHead title={copy.title} line={copy.intro} replayedAt={replayedAt} />
      {RecordType.options.map((type) => {
        const { schema, file } = recordSchemas[type];
        const sample = found.get(type);
        return (
          <Section key={type} title={type} id={type}>
            <p>
              {copy.source}{" "}
              <a href={`${site.repo}/blob/main/lib/schemas/${file}`} className="typed">
                lib/schemas/{file}
              </a>
            </p>
            <div className="mt-3 grid gap-6 lg:grid-cols-2">
              <details>
                <summary className="underline underline-offset-4">{copy.schema}</summary>
                <Block value={z.toJSONSchema(schema)} />
              </details>
              {sample ? (
                <div className="min-w-0">
                  <Link href={`/runs/${sample.runId}`}>{copy.instance(sample.runId)}</Link>
                  <Block value={sample.data} />
                </div>
              ) : (
                <p className="text-faded">{copy.noInstance}</p>
              )}
            </div>
          </Section>
        );
      })}
    </Page>
  );
}
