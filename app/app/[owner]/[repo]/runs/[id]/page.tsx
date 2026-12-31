import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MigrationView } from "@/components/migration-view";
import { OpenPull } from "@/components/open-pull";
import { Page, Section } from "@/components/page";
import { RunTabs } from "@/components/run-tabs";
import { Refresh } from "@/components/refresh";
import { cases, run as copy } from "@/content/copy";
import { loadRun } from "@/lib/run-access";

export async function generateMetadata({ params }: PageProps<"/app/[owner]/[repo]/runs/[id]">): Promise<Metadata> {
  return { title: copy.title((await params).id) };
}

export default async function RepoRunPage({ params }: PageProps<"/app/[owner]/[repo]/runs/[id]">) {
  const { id, owner, repo } = await params;
  const loaded = await loadRun(id);
  if (loaded?.document.run.subject !== `${owner}/${repo}`) notFound();
  const { run } = loaded.document;
  if (run.summary.kind !== "migrate") {
    return (
      <Page>
        {run.status !== "failed" && <Refresh seconds={8} />}
        <h1 className="break-words">{run.subject}</h1>
        <RunTabs initial={loaded} />
      </Page>
    );
  }
  const { migration } = run.summary;
  return (
    <MigrationView migration={migration} run={run} replayed={loaded.replayed}>
      {!migration.pull && (
        <Section title={cases.sections.pull}>
          <OpenPull path={`/api/runs/${id}/pull`} />
        </Section>
      )}
    </MigrationView>
  );
}
