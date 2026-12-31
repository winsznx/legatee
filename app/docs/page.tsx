import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { docs, site } from "@/content/copy";

export const metadata: Metadata = { title: docs.title };

export default function DocsPage() {
  return (
    <Page>
      <h1>{docs.title}</h1>
      <ul className="mt-8 max-w-3xl border-t border-ink">
        {Object.entries(docs.pages).map(([slug, { title, summary }]) => (
          <li key={slug} className="border-b border-rule py-4">
            <Link href={`/docs/${slug}`} className="text-xl">
              {title}
            </Link>
            <p className="mt-1">{summary}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8">
        <a href={`${site.repo}#limits`} className="underline decoration-oxblood underline-offset-4">
              {docs.limits}
            </a>
      </p>
    </Page>
  );
}
