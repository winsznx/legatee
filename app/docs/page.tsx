import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { docs } from "@/content/copy";

export const metadata: Metadata = { title: docs.title };

export default function DocsPage() {
  return <PageTitle title={docs.title} />;
}
