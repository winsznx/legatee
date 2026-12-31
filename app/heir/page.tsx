import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Label } from "@/components/marks";
import { Page } from "@/components/page";
import { Stamp } from "@/components/stamp";
import { heir as copy } from "@/content/copy";
import { longDate } from "@/lib/format";
import { loadHeirs } from "@/lib/heir/load";
import { countParity } from "@/lib/heir/parity";

export const metadata: Metadata = { title: copy.title };

export default async function HeirsPage() {
  await connection();
  const heirs = await loadHeirs();
  return (
    <Page>
      <h1>{copy.title}</h1>
      <ul className="mt-10 border-t border-ink">
        {heirs.map(({ heir, replayed }) => {
          const { matched, total } = countParity(heir.parity);
          return (
            <li key={heir.slug} className="grid items-center gap-8 border-b border-rule py-8 md:grid-cols-[1fr_auto]">
              <div>
                <h2>
                  <Link href={`/heir/${heir.slug}`}>{copy.pageTitle(heir.name)}</Link>
                </h2>
                <p className="typed mt-2">{heir.oldModel}</p>
                <p className="mt-3 flex flex-wrap items-baseline gap-3">
                  {heir.standIn && <Label kind="stand_in" />}
                  {replayed && <Label kind="replayed" />}
                  {heir.testament[0] && <span>{copy.recordedOn(longDate(heir.testament[0].recordedAt))}</span>}
                </p>
                {heir.standIn && <p className="mt-3 max-w-2xl text-faded">{copy.standIn}</p>}
              </div>
              {total > 0 && total === heir.testament.length && <Stamp matched={matched} total={total} />}
            </li>
          );
        })}
      </ul>
      {heirs.length === 0 && <p className="mt-6">{copy.none}</p>}
    </Page>
  );
}
