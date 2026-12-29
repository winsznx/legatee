import { docs, site } from "@/content/copy";

export function llmsIndex(origin: string): string {
  const pages = Object.entries(docs.pages).map(([slug, title]) => `- [${title}](${origin}/docs/${slug})`);
  return [`# ${site.name}`, "", `> ${site.description}`, "", `## ${docs.title}`, "", ...pages, ""].join("\n");
}
