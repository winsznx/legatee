import { z } from "zod";
import { Provider } from "./status";

export const Reroute = z.object({
  target: z.string().min(1),
  since: z.iso.date().nullable(),
});
export type Reroute = z.infer<typeof Reroute>;

export const ScheduleEntry = z.object({
  provider: Provider,
  modelId: z.string().regex(/^[a-z0-9][a-z0-9.\-]*$/i),
  state: z.enum(["active", "deprecated", "retired"]),
  shutdownDate: z.iso.date().nullable(),
  noticeDate: z.iso.date().nullable(),
  replacements: z.array(z.string()),
  reroute: Reroute.nullable(),
});
export type ScheduleEntry = z.infer<typeof ScheduleEntry>;

export const ScheduleSnapshot = z.object({
  provider: Provider,
  url: z.url(),
  fetchedAt: z.iso.datetime(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().positive(),
  entries: z.array(ScheduleEntry).min(1),
});
export type ScheduleSnapshot = z.infer<typeof ScheduleSnapshot>;
