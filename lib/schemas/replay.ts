import { z } from "zod";

export const Usage = z.object({
  input: z.number().int().nonnegative(),
  cached: z.number().int().nonnegative(),
  output: z.number().int().nonnegative(),
});
export type Usage = z.infer<typeof Usage>;

export const ToolUse = z.object({ name: z.string(), arguments: z.string() });
export type ToolUse = z.infer<typeof ToolUse>;

export const ProviderReply = z.object({
  provider: z.string(),
  requested: z.string(),
  answeredBy: z.string().nullable(),
  status: z.number().int(),
  requestId: z.string().nullable(),
  text: z.string(),
  toolCalls: z.array(ToolUse),
  refusal: z.boolean(),
  usage: Usage.nullable(),
  latencyMs: z.number().int().nonnegative(),
  at: z.iso.datetime(),
  retryAfterSeconds: z.number().nullable(),
  error: z.object({ type: z.string().nullable(), message: z.string(), param: z.string().nullable() }).nullable(),
});
export type ProviderReply = z.infer<typeof ProviderReply>;
