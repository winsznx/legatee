import { docs, site } from "@/content/copy";

const heading = [`# ${site.name}`, "", `> ${site.description}`, ""];

export function llmsIndex(origin: string): string {
  const pages = Object.entries(docs.pages).map(([slug, { title, summary }]) => `- [${title}](${origin}/docs/${slug}): ${summary}`);
  return [...heading, `## ${docs.title}`, "", ...pages, ""].join("\n");
}

export function llmsFull(origin: string): string {
  const pages = Object.values(docs.pages).map(({ title, body }) => `# ${title}\n\n${body.replaceAll("](/", `](${origin}/`)}\n`);
  return [...heading, ...pages].join("\n");
}
