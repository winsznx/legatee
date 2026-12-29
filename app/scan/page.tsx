import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { scan } from "@/content/copy";

export const metadata: Metadata = { title: scan.title };

export default function ScanPage() {
  return <PageTitle title={scan.title} />;
}
