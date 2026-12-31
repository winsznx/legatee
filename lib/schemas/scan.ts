import { z } from "zod";
import { CallKind } from "./replay";
import { Reroute } from "./schedule";
import { Provider, StatusKind } from "./status";

export const SeenReroute = z.object({
  asked: z.string(),
  answeredBy: z.string(),
  at: z.iso.datetime(),
  requestId: z.string().nullable(),
});
export type SeenReroute = z.infer<typeof SeenReroute>;

export const Finding = z.object({
  modelId: z.string(),
  provider: Provider,
  status: StatusKind,
  date: z.iso.date().nullable(),
  replacements: z.array(z.string()),
  reroute: Reroute.nullable(),
  seen: SeenReroute.nullable(),
  fineTuneBase: z.string().nullable(),
  file: z.string(),
  line: z.number().int().positive(),
  call: CallKind,
});
export type Finding = z.infer<typeof Finding>;

export const SkippedFile = z.object({ file: z.string(), reason: z.enum(["secret", "too_large"]) });
export type SkippedFile = z.infer<typeof SkippedFile>;

export const SnapshotRef = z.object({
  provider: Provider,
  url: z.string(),
  fetchedAt: z.iso.datetime(),
  sha256: z.string(),
  problem: z.enum(["unreachable", "changed_shape"]).nullable(),
});
export type SnapshotRef = z.infer<typeof SnapshotRef>;

export const Inventory = z.object({
  repo: z.string(),
  commit: z.string(),
  scannedAt: z.iso.datetime(),
  filesRead: z.number().int(),
  skipped: z.array(SkippedFile),
  findings: z.array(Finding),
  snapshots: z.array(SnapshotRef),
});
export type Inventory = z.infer<typeof Inventory>;
