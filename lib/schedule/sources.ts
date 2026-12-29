import { createHash } from "node:crypto";
import { ScheduleSnapshot, type ScheduleEntry } from "@/lib/schemas/schedule";
import type { Provider } from "@/lib/schemas/status";
import { parseAnthropicDeprecations } from "./anthropic";
import { parseGoogleDeprecations } from "./google";
import { parseOpenAiCatalog, parseOpenAiDeprecations } from "./openai";

export const scheduleUrls: Record<Provider, string> = {
  openai: "https://developers.openai.com/api/docs/deprecations.md",
  anthropic: "https://platform.claude.com/docs/en/about-claude/model-deprecations.md",
  google: "https://ai.google.dev/gemini-api/docs/deprecations.md.txt",
};

const openAiCatalogUrl = "https://developers.openai.com/api/docs/models/all.md";
const timeoutMs = 20_000;

export class ScheduleFetchError extends Error {
  constructor(
    readonly url: string,
    readonly status: number,
  ) {
    super(`${url} answered ${status}`);
  }
}

async function fetchPage(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { accept: "text/markdown, text/plain" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!response.ok) throw new ScheduleFetchError(url, response.status);
  return response.text();
}

async function parse(provider: Provider, page: string, today: string): Promise<ScheduleEntry[]> {
  if (provider === "anthropic") return parseAnthropicDeprecations(page, today);
  if (provider === "google") return parseGoogleDeprecations(page, today);
  const scheduled = parseOpenAiDeprecations(page, today);
  return [...scheduled, ...parseOpenAiCatalog(await fetchPage(openAiCatalogUrl), scheduled)];
}

export async function readSchedule(provider: Provider): Promise<{ snapshot: ScheduleSnapshot; page: string }> {
  const url = scheduleUrls[provider];
  const page = await fetchPage(url);
  const fetchedAt = new Date().toISOString();
  const snapshot = ScheduleSnapshot.parse({
    provider,
    url,
    fetchedAt,
    sha256: createHash("sha256").update(page).digest("hex"),
    bytes: Buffer.byteLength(page),
    entries: await parse(provider, page, fetchedAt.slice(0, 10)),
  });
  return { snapshot, page };
}
