import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { cases } from "@/content/copy";

export const metadata: Metadata = { title: cases.title };

export default function CasesPage() {
  return <PageTitle title={cases.title} />;
}
