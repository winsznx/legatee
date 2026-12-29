import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { tools } from "@/content/copy";

export const metadata: Metadata = { title: tools.title };

export default function ToolsPage() {
  return <PageTitle title={tools.title} />;
}
