import type { Metadata } from "next";
import { Page } from "@/components/page";
import { ScanForm } from "@/components/scan-form";
import { scan } from "@/content/copy";
import { caseDefinitions } from "@/lib/cases";

export const metadata: Metadata = { title: scan.title };

export default function ScanPage() {
  return (
    <Page>
      <h1>{scan.title}</h1>
      <ScanForm chips={caseDefinitions.map(({ upstream }) => upstream)} />
    </Page>
  );
}
