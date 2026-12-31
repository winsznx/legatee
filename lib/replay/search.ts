import type { Trace } from "../trace/record";
import type { ReplayCase } from "../schemas/replay";
import { searchTool } from "../providers/google";
import { takeGoogleSlot } from "../providers/pace";
import { askModel, type ProviderKeys } from "./ask";
import type { Pair } from "./run";

export const searchRefused = (model: string) => `This key can't use Google Search with ${model}, so every case ran without the search tool.`;

export async function searchIsRefused({ provider, to }: Pair, keys: ProviderKeys, cases: readonly ReplayCase[], trace: Trace): Promise<boolean> {
  const key = keys.google;
  const search = cases.flatMap((replay) => replay.tools).find((tool) => tool.name === searchTool);
  if (provider !== "google" || !key || !search) return false;
  await takeGoogleSlot();
  const question = { api: "generateContent" as const, messages: [{ role: "user" as const, content: "What day is it? One line." }], responseFormat: null, params: {} };
  const reply = await trace.tool("provider.call", { model: to, probe: searchTool }, () => askModel(provider, to, { ...question, tools: [search] }, key), {
    preview: ({ text, error }) => error?.message ?? text,
    requestId: ({ requestId }) => requestId,
    failed: ({ error }) => error !== null,
  });
  if (reply.status !== 429) return false;
  await takeGoogleSlot();
  const plain = await trace.tool("provider.call", { model: to, probe: "no tools" }, () => askModel(provider, to, { ...question, tools: [] }, key), {
    preview: ({ text, error }) => error?.message ?? text,
    failed: ({ error }) => error !== null,
  });
  if (plain.error) return false;
  trace.guardrail({ rule: "unverified", subject: to, reason: searchRefused(to) });
  return true;
}
