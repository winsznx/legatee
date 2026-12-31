import { z } from "zod";
import type { ProviderReply, ToolDef } from "../schemas/replay";
import { post } from "./fetch";
import { parseJson } from "./openai";

const apiVersion = "2023-06-01";

const Reply = z.looseObject({
  id: z.string(),
  model: z.string(),
  stop_reason: z.string().nullish(),
  content: z.array(
    z.discriminatedUnion("type", [
      z.looseObject({ type: z.literal("text"), text: z.string() }),
      z.looseObject({ type: z.literal("tool_use"), name: z.string(), input: z.unknown() }),
      z.looseObject({ type: z.literal("thinking") }),
    ]),
  ),
  usage: z.looseObject({
    input_tokens: z.number(),
    cache_read_input_tokens: z.number().nullish(),
    output_tokens: z.number(),
  }),
});

const Failure = z.looseObject({ error: z.looseObject({ type: z.string(), message: z.string() }) });

export interface MessagesRequest {
  model: string;
  system: string;
  messages: { role: string; content: string }[];
  tools: ToolDef[];
  params: Record<string, unknown>;
  key: string;
}

export async function messages({ model, system, messages, tools, params, key }: MessagesRequest): Promise<ProviderReply> {
  const started = Date.now();
  const response = await post(
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": key, "anthropic-version": apiVersion },
    {
      max_tokens: 2048,
      ...params,
      model,
      messages,
      ...(system && { system }),
      ...(tools.length && {
        tools: tools.map(({ name, description, parameters }) => ({ name, description, input_schema: parameters })),
      }),
    },
  );
  const text = await response.text();
  const base = {
    provider: "anthropic",
    requested: model,
    status: response.status,
    requestId: response.headers.get("request-id"),
    latencyMs: Date.now() - started,
    at: new Date(started).toISOString(),
    retryAfterSeconds: Number(response.headers.get("retry-after")) || null,
  };
  const reply = response.ok ? Reply.safeParse(parseJson(text)) : null;
  if (reply?.success) {
    const { content, usage, stop_reason } = reply.data;
    const cached = usage.cache_read_input_tokens ?? 0;
    return {
      ...base,
      answeredBy: reply.data.model,
      text: content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join(""),
      toolCalls: content.flatMap((block) =>
        block.type === "tool_use" ? [{ name: block.name, arguments: JSON.stringify(block.input) }] : [],
      ),
      refusal: stop_reason === "refusal",
      usage: { input: usage.input_tokens + cached, cached, output: usage.output_tokens },
      error: null,
    };
  }
  const failure = Failure.safeParse(parseJson(text));
  const message = failure.success ? failure.data.error.message : text.slice(0, 500);
  return {
    ...base,
    answeredBy: null,
    text: "",
    toolCalls: [],
    refusal: false,
    usage: null,
    error: {
      type: failure.success ? failure.data.error.type : null,
      message,
      param: response.status === 400 ? (/`?(temperature|top_p|top_k)`?/.exec(message)?.[1] ?? null) : null,
    },
  };
}
