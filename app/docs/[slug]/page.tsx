import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { Prose } from "@/components/prose";
import { docs, site } from "@/content/copy";
import type { DocPage } from "@/content/docs";

const pages = new Map<string, DocPage>(Object.entries(docs.pages));

export const dynamicParams = false;

export const generateStaticParams = () => [...pages.keys()].map((slug) => ({ slug }));

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const page = pages.get((await params).slug);
  return { title: page?.title, description: page?.summary };
}

export default async function DocPageView({ params }: PageProps<"/docs/[slug]">) {
  const { slug: current } = await params;
  const page = pages.get(current);
  if (!page) notFound();
  return (
    <Page>
      <div className="grid gap-10 lg:grid-cols-[1fr_16rem]">
        <article className="min-w-0">
          <h1 className="mb-6">{page.title}</h1>
          <Prose text={page.body} />
        </article>
        <nav aria-label={docs.title} className="border-t border-ink pt-4 lg:border-t-0 lg:pt-3">
          <ul className="grid">
            {[...pages].map(([slug, { title }]) => (
              <li key={slug}>
                <Link href={`/docs/${slug}`} aria-current={slug === current ? "page" : undefined} className="block py-2 aria-[current=page]:text-oxblood">
                  {title}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-6">
            <a href={`${site.repo}#limits`} className="underline decoration-oxblood underline-offset-4">
              {docs.limits}
            </a>
          </p>
        </nav>
      </div>
    </Page>
  );
}
