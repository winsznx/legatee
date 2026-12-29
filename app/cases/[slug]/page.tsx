import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";

export async function generateMetadata({ params }: PageProps<"/cases/[slug]">): Promise<Metadata> {
  return { title: (await params).slug };
}

export default async function CasePage({ params }: PageProps<"/cases/[slug]">) {
  return <PageTitle title={(await params).slug} />;
}
