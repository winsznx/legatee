import { z } from "zod";
import { Usage } from "./replay";

export const HeldOutRow = z.object({ input: z.string().min(1), label: z.string().optional() });
export type HeldOutRow = z.infer<typeof HeldOutRow>;

export const TestamentRow = z.object({
  row: z.number().int().positive(),
  input: z.string(),
  answer: z.string(),
  label: z.string().optional(),
  requested: z.string(),
  answeredBy: z.string(),
  requestId: z.string().nullable(),
  recordedAt: z.iso.datetime(),
  latencyMs: z.number().int().nonnegative(),
  usage: Usage,
  sha256: z.string().length(64),
});
export type TestamentRow = z.infer<typeof TestamentRow>;

export const RowOrigin = z.enum(["original", "distilled", "augmented"]);
export type RowOrigin = z.infer<typeof RowOrigin>;

export const TrainingRow = z.object({
  prompt: z.string().min(1),
  completion: z.string().min(1),
  origin: RowOrigin,
});
export type TrainingRow = z.infer<typeof TrainingRow>;

export const TrainingFileReport = z.object({
  read: z.number().int(),
  kept: z.number().int(),
  dropped: z.object({
    duplicate: z.number().int(),
    empty: z.number().int(),
    leaked: z.number().int(),
  }),
  origins: z.record(RowOrigin, z.number().int()),
});
export type TrainingFileReport = z.infer<typeof TrainingFileReport>;

export const TrainerStatus = z.enum(["pending", "running", "succeeded", "failed", "cancelled"]);
export type TrainerStatus = z.infer<typeof TrainerStatus>;

export const TrainerRun = z.object({
  trainer: z.enum(["Adaption AutoScientist", "Together AI", "mlx-lm"]),
  runId: z.string(),
  datasetId: z.string().nullable(),
  baseModel: z.string(),
  status: TrainerStatus,
  iterations: z.number().int(),
  winRate: z.number().nullable(),
  downloadable: z.boolean(),
  createdAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  error: z.string().nullable(),
});
export type TrainerRun = z.infer<typeof TrainerRun>;

export const ParityRow = z.object({
  row: z.number().int().positive(),
  input: z.string(),
  old: z.string(),
  heir: z.string(),
  label: z.string().optional(),
  matched: z.boolean(),
  failedCheck: z.string().nullable(),
  latencyMs: z.number().int().nonnegative(),
  answeredAt: z.iso.datetime(),
});
export type ParityRow = z.infer<typeof ParityRow>;

export const ShadowPair = z.object({
  requestId: z.string(),
  input: z.string(),
  old: z.string(),
  heir: z.string(),
  matched: z.boolean(),
  at: z.iso.datetime(),
});
export type ShadowPair = z.infer<typeof ShadowPair>;

export const ServingNumbers = z.object({
  measuredAt: z.iso.datetime(),
  rows: z.number().int(),
  p50Ms: z.number(),
  p95Ms: z.number(),
  tokensPerSecond: z.number().nullable(),
  memoryMb: z.number().nullable(),
  threads: z.number().int().nullable(),
});
export type ServingNumbers = z.infer<typeof ServingNumbers>;

export const HeirRecord = z.object({
  slug: z.string(),
  name: z.string(),
  standIn: z.boolean(),
  oldModel: z.string(),
  shutdown: z.iso.date(),
  fineTuningClosed: z.iso.date(),
  runId: z.string().nullable(),
  state: z.enum(["recording", "training", "loading", "comparing", "ready", "failed"]),
  error: z.string().nullable(),
  heldOutSha256: z.string(),
  testament: z.array(TestamentRow),
  training: TrainingFileReport.nullable(),
  trainer: TrainerRun.nullable(),
  timeline: z.array(z.object({ at: z.string(), status: TrainerStatus, iterations: z.number().int() })),
  credits: z.number().nullable(),
  parity: z.array(ParityRow),
  serving: ServingNumbers.nullable(),
  heirPrefix: z.string(),
  samples: z.array(z.string()),
  adapter: z.string().nullable(),
  pull: z.object({ url: z.url(), number: z.number().int(), repo: z.string(), files: z.array(z.string()) }).nullable(),
});
export type HeirRecord = z.infer<typeof HeirRecord>;

export const HeirEstimate = z.object({
  read: z.number().int(),
  kept: z.number().int(),
  heldOut: z.number().int(),
  added: z.number().int(),
  recordingUsd: z.number().nullable(),
});
export type HeirEstimate = z.infer<typeof HeirEstimate>;
