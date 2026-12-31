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
