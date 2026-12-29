import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { memory } from "@/content/copy";

export const metadata: Metadata = { title: memory.title };

export default function MemoryPage() {
  return <PageTitle title={memory.title} />;
}
