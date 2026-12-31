import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { RunTabs } from "@/components/run-tabs";
import { run } from "@/content/copy";
import { loadRun } from "@/lib/run-access";

export async function generateMetadata({ params }: PageProps<"/runs/[id]">): Promise<Metadata> {
  return { title: run.title((await params).id) };
}

export default async function RunPage({ params }: PageProps<"/runs/[id]">) {
  const { id } = await params;
  const loaded = await loadRun(id);
  if (!loaded) notFound();
  return (
    <Page>
      <h1>{run.heading(loaded.document.run.subject)}</h1>
      <p className="typed mt-2 text-faded">{run.title(id)}</p>
      <RunTabs initial={loaded} />
    </Page>
  );
}
