import { z } from "zod";
import type { ProviderReply, ResponseFormat, ToolDef } from "../schemas/replay";
import { post } from "./fetch";
import { parseJson } from "./openai";

const Reply = z.looseObject({
  modelVersion: z.string(),
  responseId: z.string().nullish(),
  candidates: z
    .array(
      z.looseObject({
        finishReason: z.string().nullish(),
        content: z
          .looseObject({
            parts: z
              .array(
                z.looseObject({
                  text: z.string().optional(),
                  thought: z.boolean().optional(),
                  functionCall: z.looseObject({ name: z.string(), args: z.unknown() }).optional(),
                }),
              )
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  usageMetadata: z.looseObject({
    promptTokenCount: z.number().nullish(),
    cachedContentTokenCount: z.number().nullish(),
    candidatesTokenCount: z.number().nullish(),
    thoughtsTokenCount: z.number().nullish(),
  }),
});

const Failure = z.looseObject({
  error: z.looseObject({
    message: z.string(),
    status: z.string().nullish(),
    details: z.array(z.looseObject({ retryDelay: z.string().optional() })).nullish(),
  }),
});

export interface GenerateRequest {
  model: string;
  system: string;
  messages: { role: string; content: string }[];
  tools: ToolDef[];
  responseFormat: ResponseFormat | null;
  params: Record<string, unknown>;
  key: string;
}

export const searchTool = "google_search";

export async function generateContent(request: GenerateRequest): Promise<ProviderReply> {
  const { model, system, messages, tools, responseFormat, params, key } = request;
  const started = Date.now();
  const functions = tools.filter((tool) => tool.name !== searchTool);
  const googleTools = [
    ...(functions.length
      ? [{ functionDeclarations: functions.map(({ name, description, parameters }) => ({ name, description, parameters })) }]
      : []),
    ...(functions.length < tools.length ? [{ google_search: {} }] : []),
  ];
  const response = await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": key },
    {
      contents: messages.map(({ role, content }) => ({
        role: role === "assistant" ? "model" : "user",
        parts: [{ text: content }],
      })),
      ...(system && { systemInstruction: { parts: [{ text: system }] } }),
      ...(googleTools.length && { tools: googleTools }),
      generationConfig: {
        ...params,
        ...(responseFormat && { responseMimeType: "application/json", responseJsonSchema: responseFormat.schema }),
      },
    },
  );
  const text = await response.text();
  const base = {
    provider: "google",
    requested: model,
    status: response.status,
    latencyMs: Date.now() - started,
    at: new Date(started).toISOString(),
  };
  const reply = response.ok ? Reply.safeParse(parseJson(text)) : null;
  if (reply?.success) {
    const { candidates, usageMetadata: usage, modelVersion, responseId } = reply.data;
    const parts = candidates?.[0]?.content?.parts ?? [];
    return {
      ...base,
      answeredBy: modelVersion,
      requestId: responseId ?? null,
      text: parts.flatMap((part) => (part.text && !part.thought ? [part.text] : [])).join(""),
      toolCalls: parts.flatMap(({ functionCall }) =>
        functionCall ? [{ name: functionCall.name, arguments: JSON.stringify(functionCall.args ?? {}) }] : [],
      ),
      refusal: candidates?.[0]?.finishReason === "SAFETY",
      usage: {
        input: usage.promptTokenCount ?? 0,
        cached: usage.cachedContentTokenCount ?? 0,
        output: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
      },
      retryAfterSeconds: null,
      error: null,
    };
  }
  const failure = Failure.safeParse(parseJson(text));
  const delay = failure.success ? failure.data.error.details?.find((detail) => detail.retryDelay)?.retryDelay : undefined;
  return {
    ...base,
    answeredBy: null,
    requestId: null,
    text: "",
    toolCalls: [],
    refusal: false,
    usage: null,
    retryAfterSeconds: delay ? Math.ceil(Number.parseFloat(delay)) : null,
    error: {
      type: failure.success ? (failure.data.error.status ?? null) : null,
      message: failure.success ? failure.data.error.message : text.slice(0, 500),
      param: null,
    },
  };
}
