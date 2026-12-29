import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { connect } from "@/content/copy";

export const metadata: Metadata = { title: connect.title };

export default function ConnectPage() {
  return <PageTitle title={connect.title} />;
}
