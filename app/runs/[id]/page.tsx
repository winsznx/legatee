import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { run } from "@/content/copy";

export async function generateMetadata({ params }: PageProps<"/runs/[id]">): Promise<Metadata> {
  return { title: run.title((await params).id) };
}

export default async function RunPage({ params }: PageProps<"/runs/[id]">) {
  return <PageTitle title={run.title((await params).id)} />;
}
