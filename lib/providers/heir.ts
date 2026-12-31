import { basename } from "node:path";
import { z } from "zod";
import type { Message, ProviderReply } from "../schemas/replay";
import { chat } from "./openai";

const Adapters = z.array(z.looseObject({ id: z.number().int(), path: z.string() }));
const LoaderJob = z.looseObject({ status: z.enum(["queued", "downloading", "converting", "loaded", "failed", "unknown"]), error: z.string().optional() });
export type LoaderJob = z.infer<typeof LoaderJob>;

export class HeirUnreachableError extends Error {}

function host(): { url: string; token: string } {
  const { HEIR_HOST_URL: url, HEIR_HOST_TOKEN: token } = process.env;
  if (!url || !token) throw new HeirUnreachableError("HEIR_HOST_URL and HEIR_HOST_TOKEN are not set");
  return { url: url.replace(/\/$/, ""), token };
}

async function call<T>(schema: z.ZodType<T>, path: string, body?: unknown): Promise<T> {
  const { url, token } = host();
  try {
    const response = await fetch(`${url}${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok && response.status !== 409) throw new HeirUnreachableError(`The heir host answered ${response.status}`);
    return schema.parse(await response.json());
  } catch (error) {
    if (error instanceof HeirUnreachableError || error instanceof z.ZodError) throw error;
    throw new HeirUnreachableError(error instanceof Error ? error.message : String(error));
  }
}

const adapterIds = new Map<string, number>();

async function adapterId(name: string): Promise<number> {
  const known = adapterIds.get(name);
  if (known !== undefined) return known;
  adapterIds.clear();
  for (const { id, path } of await call(Adapters, "/lora-adapters")) adapterIds.set(basename(path, ".gguf"), id);
  const id = adapterIds.get(name);
  if (id === undefined) throw new HeirUnreachableError(`The heir host hasn't loaded ${name}`);
  return id;
}

export const loadAdapter = (name: string, url: string, base: string) => call(LoaderJob, "/loader/load", { name, url, base });
export const adapterStatus = (name: string) => call(LoaderJob, `/loader/${name}`);

export async function askHeir(name: string, messages: Message[], params: Record<string, unknown> = {}): Promise<ProviderReply> {
  const { url, token } = host();
  const reply = await chat({
    provider: "heir",
    model: name,
    key: token,
    baseUrl: `${url}/v1`,
    messages,
    params: {
      temperature: 0,
      max_tokens: 256,
      ...params,
      lora: [{ id: await adapterId(name), scale: 1 }],
      chat_template_kwargs: { enable_thinking: false },
    },
  });
  if (reply.status >= 500 || reply.status === 400) adapterIds.clear();
  return reply;
}
