import { z } from "zod";
import type { ProviderReply } from "../schemas/replay";
import { post } from "./fetch";

const Completion = z.looseObject({
  model: z.string(),
  choices: z
    .array(
      z.looseObject({
        message: z.looseObject({
          content: z.string().nullish(),
          refusal: z.string().nullish(),
          tool_calls: z
            .array(z.looseObject({ function: z.looseObject({ name: z.string(), arguments: z.string() }) }))
            .nullish(),
        }),
      }),
    )
    .min(1),
  usage: z
    .looseObject({
      prompt_tokens: z.number(),
      completion_tokens: z.number(),
      prompt_tokens_details: z.looseObject({ cached_tokens: z.number().nullish() }).nullish(),
    })
    .nullish(),
});

const Failure = z.looseObject({
  error: z.looseObject({
    message: z.string(),
    type: z.string().nullish(),
    code: z.union([z.string(), z.number()]).nullish(),
    param: z.string().nullish(),
  }),
});

export interface ChatRequest {
  model: string;
  messages: unknown[];
  params?: Record<string, unknown>;
  key: string;
  baseUrl?: string;
  provider?: string;
}

export async function chat({
  model,
  messages,
  params = {},
  key,
  baseUrl = "https://api.openai.com/v1",
  provider = "openai",
}: ChatRequest): Promise<ProviderReply> {
  const started = Date.now();
  const response = await post(
    `${baseUrl}/chat/completions`,
    { authorization: `Bearer ${key}` },
    { ...params, model, messages },
  );
  const body = await response.text();
  const base = {
    provider,
    requested: model,
    status: response.status,
    requestId: response.headers.get("x-request-id"),
    latencyMs: Date.now() - started,
    at: new Date(started).toISOString(),
    retryAfterSeconds: Number(response.headers.get("retry-after")) || null,
  };
  const completion = response.ok ? Completion.safeParse(parseJson(body)) : null;
  if (completion?.success) {
    const { model: answeredBy, choices, usage } = completion.data;
    const message = choices[0]?.message;
    const cached = usage?.prompt_tokens_details?.cached_tokens ?? 0;
    return {
      ...base,
      answeredBy,
      text: message?.content ?? "",
      toolCalls: message?.tool_calls?.map((call) => ({ name: call.function.name, arguments: call.function.arguments })) ?? [],
      refusal: Boolean(message?.refusal),
      usage: usage ? { input: usage.prompt_tokens, cached, output: usage.completion_tokens } : null,
      error: null,
    };
  }
  const failure = Failure.safeParse(parseJson(body));
  return {
    ...base,
    answeredBy: null,
    text: "",
    toolCalls: [],
    refusal: false,
    usage: null,
    error: failure.success
      ? {
          type: String(failure.data.error.code ?? failure.data.error.type ?? "") || null,
          message: failure.data.error.message,
          param: failure.data.error.param ?? null,
        }
      : { type: null, message: body.slice(0, 500), param: null },
  };
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
