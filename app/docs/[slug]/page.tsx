import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/page-title";
import { docs } from "@/content/copy";

const titles = new Map<string, string>(Object.entries(docs.pages));

export const dynamicParams = false;

export function generateStaticParams() {
  return [...titles.keys()].map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  return { title: titles.get((await params).slug) };
}

export default async function DocPage({ params }: PageProps<"/docs/[slug]">) {
  const title = titles.get((await params).slug);
  if (!title) notFound();
  return <PageTitle title={title} />;
}
