import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { heir } from "@/content/copy";

export const metadata: Metadata = { title: heir.title };

export default function HeirCasesPage() {
  return <PageTitle title={heir.title} />;
}
