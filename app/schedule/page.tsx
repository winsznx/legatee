import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { schedule } from "@/content/copy";

export const metadata: Metadata = { title: schedule.title };

export default function SchedulePage() {
  return <PageTitle title={schedule.title} />;
}
