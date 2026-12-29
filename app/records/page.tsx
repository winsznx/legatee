import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { records } from "@/content/copy";

export const metadata: Metadata = { title: records.title };

export default function RecordsPage() {
  return <PageTitle title={records.title} />;
}
