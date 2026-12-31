import { z } from "zod";
import { BaselineKind, VerdictKind } from "./status";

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

export const SavedAnswer = ProviderReply;
export type SavedAnswer = ProviderReply;

export const CallKind = z.enum(["chat", "responses", "messages", "generateContent", "embedding", "other"]);
export type CallKind = z.infer<typeof CallKind>;

export const Message = z.object({ role: z.enum(["system", "user", "assistant"]), content: z.string() });
export type Message = z.infer<typeof Message>;

export const ToolDef = z.object({
  name: z.string(),
  description: z.string().default(""),
  parameters: z.record(z.string(), z.unknown()),
});
export type ToolDef = z.infer<typeof ToolDef>;

export const ResponseFormat = z.object({
  name: z.string(),
  schema: z.record(z.string(), z.unknown()),
});
export type ResponseFormat = z.infer<typeof ResponseFormat>;

export const CheckName = z.enum(["answered", "format", "tool", "keys", "label", "refusal", "length"]);
export type CheckName = z.infer<typeof CheckName>;

export const SourceRef = z.object({ file: z.string(), line: z.number().int().positive() });
export type SourceRef = z.infer<typeof SourceRef>;

export const CallTemplate = z.object({
  source: SourceRef,
  scope: z.string().nullable(),
  scopeHash: z.string(),
  api: CallKind,
  system: z.string(),
  user: z.string(),
  tools: z.array(ToolDef),
  responseFormat: ResponseFormat.nullable(),
  params: z.record(z.string(), z.unknown()),
});
export type CallTemplate = z.infer<typeof CallTemplate>;

export const ReplayCase = z.object({
  id: z.string(),
  template: z.number().int().nonnegative(),
  values: z.record(z.string(), z.string()),
  origin: z.enum(["repo", "generated"]),
  source: SourceRef,
  inputSource: SourceRef.nullable(),
  api: CallKind,
  messages: z.array(Message),
  tools: z.array(ToolDef).default([]),
  responseFormat: ResponseFormat.nullable(),
  params: z.record(z.string(), z.unknown()),
  checks: z.array(CheckName),
  hash: z.string(),
});
export type ReplayCase = z.infer<typeof ReplayCase>;

export const JudgeOpinion = z.object({
  meaning: z.enum(["same", "different"]),
  span: z.string(),
  model: z.string(),
  order: z.enum(["old_first", "new_first"]),
});
export type JudgeOpinion = z.infer<typeof JudgeOpinion>;

export const CaseResult = z.object({
  caseId: z.string(),
  verdict: VerdictKind,
  decidedBy: z.union([CheckName, z.literal("judge"), z.null()]),
  note: z.string(),
  baseline: BaselineKind,
  old: SavedAnswer.nullable(),
  next: SavedAnswer.nullable(),
  judge: z.array(JudgeOpinion),
});
export type CaseResult = z.infer<typeof CaseResult>;

export const RejectedParam = z.object({
  model: z.string(),
  param: z.string(),
  status: z.number().int(),
  message: z.string(),
  learnedAt: z.iso.datetime(),
  runId: z.string(),
});
export type RejectedParam = z.infer<typeof RejectedParam>;

export const TextEdit = z.object({
  file: z.string(),
  before: z.string().min(1),
  after: z.string(),
  reason: z.string(),
});
export type TextEdit = z.infer<typeof TextEdit>;

export const MigrationPatch = z.object({
  ids: z.array(TextEdit),
  parameters: z.array(TextEdit.extend({ param: z.string() })),
  prompts: z.array(TextEdit.extend({ caseIds: z.array(z.string()).min(1) })),
});
export type MigrationPatch = z.infer<typeof MigrationPatch>;
