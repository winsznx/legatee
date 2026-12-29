import { z } from "zod";

export const Provider = z.enum(["openai", "anthropic", "google"]);
export type Provider = z.infer<typeof Provider>;

export const StatusKind = z.enum(["retired", "rerouted", "dying", "fine", "no_successor", "unknown"]);
export type StatusKind = z.infer<typeof StatusKind>;

export const VerdictKind = z.enum(["holds", "changed", "broken", "disputed", "not_run"]);
export type VerdictKind = z.infer<typeof VerdictKind>;

export const BaselineKind = z.enum(["paired", "recorded", "none"]);
export type BaselineKind = z.infer<typeof BaselineKind>;

export const LabelKind = z.enum(["stand_in", "generated", "recorded", "replayed"]);
export type LabelKind = z.infer<typeof LabelKind>;
