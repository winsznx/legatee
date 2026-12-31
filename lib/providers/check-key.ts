import type { Provider } from "../schemas/status";

const probes: Record<Provider, (key: string) => { url: string; headers: Record<string, string> }> = {
  openai: (key) => ({ url: "https://api.openai.com/v1/models", headers: { authorization: `Bearer ${key}` } }),
  anthropic: (key) => ({ url: "https://api.anthropic.com/v1/models", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } }),
  google: (key) => ({ url: "https://generativelanguage.googleapis.com/v1beta/models", headers: { "x-goog-api-key": key } }),
};

export async function checkKey(provider: Provider, key: string): Promise<number> {
  const { url, headers } = probes[provider](key);
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  await response.body?.cancel();
  return response.status;
}
