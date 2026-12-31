import type { Provider } from "../schemas/status";
import type { ProviderReply, ReplayCase } from "../schemas/replay";
import { messages } from "../providers/anthropic";
import { generateContent } from "../providers/google";
import { chat, respond } from "../providers/openai";

export type ProviderKeys = Partial<Record<Provider, string>>;

export const serverKeys = (): ProviderKeys => ({
  openai: process.env.OPENAI_API_KEY || undefined,
  anthropic: process.env.ANTHROPIC_API_KEY || undefined,
  google: process.env.GEMINI_API_KEY || undefined,
});

type Callable = Pick<ReplayCase, "api" | "messages" | "tools" | "responseFormat" | "params">;

export function askModel(
  provider: Provider,
  model: string,
  { api, messages: turns, tools, responseFormat, params }: Callable,
  key: string,
): Promise<ProviderReply> {
  const system = turns.find((turn) => turn.role === "system")?.content ?? "";
  const rest = turns.filter((turn) => turn.role !== "system");
  switch (provider) {
    case "openai":
      if (api === "responses") {
        return respond({
          model,
          key,
          messages: turns,
          params: {
            ...params,
            ...(tools.length && { tools: tools.map((tool) => ({ type: "function", ...tool })) }),
            ...(responseFormat && { text: { format: { type: "json_schema", ...responseFormat, strict: true } } }),
          },
        });
      }
      return chat({
        model,
        key,
        messages: turns.filter((turn) => turn.content),
        params: {
          ...params,
          ...(tools.length && {
            tools: tools.map((tool) => ({ type: "function", function: tool })),
          }),
          ...(responseFormat && {
            response_format: { type: "json_schema", json_schema: { ...responseFormat, strict: true } },
          }),
        },
      });
    case "anthropic":
      return messages({ model, key, system, messages: rest, tools, params });
    case "google":
      return generateContent({ model, key, system, messages: rest, tools, responseFormat, params });
  }
}
