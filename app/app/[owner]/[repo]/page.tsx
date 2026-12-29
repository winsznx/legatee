import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";

export async function generateMetadata({ params }: PageProps<"/app/[owner]/[repo]">): Promise<Metadata> {
  const { owner, repo } = await params;
  return { title: `${owner}/${repo}` };
}

export default async function RepoPage({ params }: PageProps<"/app/[owner]/[repo]">) {
  const { owner, repo } = await params;
  return <PageTitle title={`${owner}/${repo}`} />;
}
