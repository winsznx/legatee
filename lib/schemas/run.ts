import { z } from "zod";
import { CallTemplate, CaseResult, MigrationPatch, RejectedParam, ReplayCase, SourceRef } from "./replay";
import { Inventory } from "./scan";
import { BaselineKind, Provider } from "./status";

export const RunKind = z.enum(["scan", "migrate", "rerun", "heir", "ask", "schedule"]);
export type RunKind = z.infer<typeof RunKind>;

export const RunStatus = z.enum(["queued", "running", "waiting", "succeeded", "failed", "stopped"]);
export type RunStatus = z.infer<typeof RunStatus>;

export const AgentName = z.enum([
  "Registrar",
  "Surveyor",
  "Collector",
  "Runner",
  "Examiner",
  "Drafter",
  "Testator",
  "Tutor",
  "Steward",
  "Clerk",
]);
export type AgentName = z.infer<typeof AgentName>;

export const RouteDecision = z.object({
  step: z.string(),
  agent: AgentName,
  model: z.string().nullable(),
  rule: z.string(),
  message: z.string().nullable(),
  durationMs: z.number().int().nullable(),
});
export type RouteDecision = z.infer<typeof RouteDecision>;

export const RecordType = z.enum([
  "ScheduleSnapshot",
  "Finding",
  "RouteDecision",
  "ReplayCase",
  "CaseResult",
  "MigrationPatch",
  "RejectedParam",
  "TestamentRow",
  "TrainingRow",
  "HeirRun",
  "ParityRow",
  "ShadowPair",
  "ToolCall",
  "GuardrailEvent",
  "Run",
]);
export type RecordType = z.infer<typeof RecordType>;

export const ToolName = z.enum([
  "repo.clone",
  "repo.read",
  "schedule.fetch",
  "provider.call",
  "provider.model",
  "judge.compare",
  "agent.ask",
  "files.patch",
  "blob.put",
  "adaption.upload",
  "adaption.train",
  "adaption.status",
  "adaption.download",
  "heir.load",
  "heir.ask",
  "github.branch",
  "github.commit",
  "github.pull",
]);
export type ToolName = z.infer<typeof ToolName>;

export const ToolCall = z.object({
  tool: ToolName,
  input: z.unknown(),
  outputHash: z.string().nullable(),
  outputBytes: z.number().int(),
  preview: z.string(),
  durationMs: z.number().int(),
  status: z.enum(["ok", "error"]),
  requestId: z.string().nullable(),
  costUsd: z.number().nullable(),
});
export type ToolCall = z.infer<typeof ToolCall>;

export const GuardrailRule = z.enum([
  "pull_requests_only",
  "forks_only",
  "no_execution",
  "secrets",
  "inventory_only",
  "diff_budget",
  "spend",
  "rate_limit",
  "schema",
  "unverified",
  "size",
  "visitors",
]);
export type GuardrailRule = z.infer<typeof GuardrailRule>;

export const GuardrailEvent = z.object({ rule: GuardrailRule, subject: z.string(), reason: z.string() });
export type GuardrailEvent = z.infer<typeof GuardrailEvent>;

export const MemoryEvent = z.object({
  action: z.enum(["read", "write"]),
  store: z.enum(["snapshots", "baseline", "rejected_params"]),
  detail: z.string(),
  count: z.number().int(),
  fromRun: z.string().nullable(),
});
export type MemoryEvent = z.infer<typeof MemoryEvent>;

export const TraceEvent = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("route"), at: z.iso.datetime(), data: RouteDecision }),
  z.object({ kind: z.literal("record"), at: z.iso.datetime(), type: RecordType, data: z.unknown() }),
  z.object({ kind: z.literal("memory"), at: z.iso.datetime(), data: MemoryEvent }),
  z.object({ kind: z.literal("tool"), at: z.iso.datetime(), data: ToolCall }),
  z.object({ kind: z.literal("guardrail"), at: z.iso.datetime(), data: GuardrailEvent }),
]);
export type TraceEvent = z.infer<typeof TraceEvent>;

export const UncheckedSite = z.object({ source: SourceRef, reason: z.string() });
export type UncheckedSite = z.infer<typeof UncheckedSite>;

export const PullRequestRef = z.object({
  repo: z.string(),
  number: z.number().int(),
  url: z.url(),
  branch: z.string(),
  files: z.array(z.string()),
});
export type PullRequestRef = z.infer<typeof PullRequestRef>;

export const Migration = z.object({
  repo: z.string(),
  fork: z.string().nullable(),
  provider: Provider,
  from: z.string(),
  to: z.string(),
  baseline: BaselineKind,
  inventory: Inventory,
  templates: z.array(CallTemplate),
  cases: z.array(ReplayCase),
  unchecked: z.array(UncheckedSite),
  before: z.array(CaseResult),
  after: z.array(CaseResult),
  patch: MigrationPatch,
  diff: z.string(),
  rejected: z.array(RejectedParam),
  iterations: z.number().int(),
  stopped: z.string().nullable(),
  reusedCases: z.number().int(),
  baselineRun: z.string().nullable(),
  pull: PullRequestRef.nullable(),
});
export type Migration = z.infer<typeof Migration>;

export const ScheduleChange = z.object({
  provider: Provider,
  modelId: z.string(),
  change: z.enum(["added", "removed", "date", "status", "route"]),
  before: z.string().nullable(),
  after: z.string().nullable(),
});
export type ScheduleChange = z.infer<typeof ScheduleChange>;

export const RunSummary = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("empty") }),
  z.object({ kind: z.literal("scan"), inventory: Inventory }),
  z.object({ kind: z.literal("migrate"), migration: Migration }),
  z.object({ kind: z.literal("rerun"), caseSlug: z.string(), ofRun: z.string(), results: z.array(CaseResult) }),
  z.object({ kind: z.literal("heir"), slug: z.string() }),
  z.object({ kind: z.literal("ask"), slug: z.string() }),
  z.object({ kind: z.literal("schedule"), since: z.iso.datetime().nullable(), changes: z.array(ScheduleChange) }),
]);
export type RunSummary = z.infer<typeof RunSummary>;

export const Run = z.object({
  id: z.string(),
  kind: RunKind,
  subject: z.string(),
  status: RunStatus,
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  costUsd: z.number(),
  summary: RunSummary,
  error: z.string().nullable(),
});
export type Run = z.infer<typeof Run>;

export const RunDocument = z.object({ run: Run, events: z.array(TraceEvent) });
export type RunDocument = z.infer<typeof RunDocument>;
