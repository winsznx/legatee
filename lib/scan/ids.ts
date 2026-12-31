import type { Provider } from "@/lib/schemas/status";
import { isSecretFile } from "./secrets";

export interface IdHit {
  modelId: string;
  provider: Provider;
  file: string;
  line: number;
}

const families: [Provider, string][] = [
  ["openai", String.raw`ft:[a-z0-9.\-]+(?::[A-Za-z0-9_\-]*)+`],
  ["openai", String.raw`(?:gpt-(?:\d|audio|realtime|image|live|transcribe)|chatgpt-)[a-z0-9.\-]*[a-z0-9]`],
  ["openai", String.raw`o[134](?:-(?:mini|pro|preview|deep-research))*(?:-\d{4}-\d{2}-\d{2})?(?=["'\x60])`],
  ["openai", String.raw`(?:text-(?:embedding|moderation|davinci|curie|babbage|ada)-|omni-moderation-|whisper-|tts-|dall-e-)[a-z0-9.\-]*[a-z0-9]`],
  ["anthropic", String.raw`claude-(?:\d|instant|opus|sonnet|haiku|fable|mythos)[a-z0-9.\-]*[a-z0-9]`],
  ["google", String.raw`(?:gemini-(?:\d|embedding|live)|text-embedding-00|embedding-00|imagen-\d|veo-\d)[a-z0-9.\-]*[a-z0-9]`],
];

const matchers = families.map(([provider, source]) => ({
  provider,
  pattern: new RegExp(`(?<!ft:)(?<![A-Za-z0-9_.\\-])${source}`, "g"),
}));

export const gitGrepPattern =
  "ft:gpt|gpt-[0-9a-z]|chatgpt-|[\"'`]o[134]|text-embedding|text-moderation|text-(davinci|curie|babbage|ada)|omni-moderation|whisper-|tts-1|dall-e-|claude-|gemini-|embedding-00|imagen-|veo-";

const skippedPaths =
  /(^|\/)([^/]*\.(lock|map|min\.js|svg|ipynb)|package-lock\.json|pnpm-lock\.yaml)$|(^|\/)(node_modules|dist|build|vendor)\//;

export const isScannable = (file: string) => !skippedPaths.test(file) && !isSecretFile(file);

export function idsInLine(text: string): Pick<IdHit, "modelId" | "provider">[] {
  const hits = new Map<string, Provider>();
  for (const { provider, pattern } of matchers) {
    for (const match of text.matchAll(pattern)) if (!hits.has(match[0])) hits.set(match[0], provider);
  }
  return [...hits].map(([modelId, provider]) => ({ modelId, provider }));
}

export function idsInGrepOutput(output: string): IdHit[] {
  const hits: IdHit[] = [];
  for (const record of output.split("\n")) {
    const [file, line, text] = record.split("\0");
    if (!file || !line || text === undefined || !isScannable(file)) continue;
    for (const hit of idsInLine(text)) hits.push({ ...hit, file, line: Number(line) });
  }
  return hits;
}
