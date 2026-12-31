import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MigrationView } from "@/components/migration-view";
import { Page, Section } from "@/components/page";
import { Rerun } from "@/components/rerun";
import { cases as copy } from "@/content/copy";
import { caseRun, lastRerun } from "@/lib/case-runs";
import { caseBySlug } from "@/lib/cases";
import { serverKeys } from "@/lib/replay/ask";

export async function generateMetadata({ params }: PageProps<"/cases/[slug]">): Promise<Metadata> {
  return { title: caseBySlug((await params).slug)?.upstream };
}

export default async function CasePage({ params }: PageProps<"/cases/[slug]">) {
  const { slug } = await params;
  const definition = caseBySlug(slug);
  if (!definition) notFound();
  const [found, last] = await Promise.all([caseRun(slug), lastRerun(slug)]);
  if (!found) {
    return (
      <Page>
        <h1>{definition.upstream}</h1>
        <p className="mt-6">{copy.notYet}</p>
      </Page>
    );
  }
  return (
    <MigrationView {...found}>
      {serverKeys()[found.migration.provider] && (
        <Section title={copy.sections.live}>
          <Rerun slug={slug} saved={found.migration.after} last={last} />
        </Section>
      )}
    </MigrationView>
  );
}
