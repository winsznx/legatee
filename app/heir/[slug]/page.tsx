import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";

export async function generateMetadata({ params }: PageProps<"/heir/[slug]">): Promise<Metadata> {
  return { title: (await params).slug };
}

export default async function HeirCasePage({ params }: PageProps<"/heir/[slug]">) {
  return <PageTitle title={(await params).slug} />;
}
