import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { guardrails } from "@/content/copy";

export const metadata: Metadata = { title: guardrails.title };

export default function GuardrailsPage() {
  return <PageTitle title={guardrails.title} />;
}
