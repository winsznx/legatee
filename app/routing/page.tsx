import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { routing } from "@/content/copy";

export const metadata: Metadata = { title: routing.title };

export default function RoutingPage() {
  return <PageTitle title={routing.title} />;
}
