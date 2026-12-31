import type { z } from "zod";
import { ParityRow, ShadowPair, TestamentRow, TrainerRun, TrainingRow } from "./heir";
import { CaseResult, MigrationPatch, RejectedParam, ReplayCase } from "./replay";
import { GuardrailEvent, RouteDecision, Run, ToolCall, type RecordType } from "./run";
import { Finding } from "./scan";
import { ScheduleSnapshot } from "./schedule";

export const recordSchemas: Record<RecordType, { schema: z.ZodType; file: string }> = {
  ScheduleSnapshot: { schema: ScheduleSnapshot, file: "schedule.ts" },
  Finding: { schema: Finding, file: "scan.ts" },
  RouteDecision: { schema: RouteDecision, file: "run.ts" },
  ReplayCase: { schema: ReplayCase, file: "replay.ts" },
  CaseResult: { schema: CaseResult, file: "replay.ts" },
  MigrationPatch: { schema: MigrationPatch, file: "replay.ts" },
  RejectedParam: { schema: RejectedParam, file: "replay.ts" },
  TestamentRow: { schema: TestamentRow, file: "heir.ts" },
  TrainingRow: { schema: TrainingRow, file: "heir.ts" },
  HeirRun: { schema: TrainerRun, file: "heir.ts" },
  ParityRow: { schema: ParityRow, file: "heir.ts" },
  ShadowPair: { schema: ShadowPair, file: "heir.ts" },
  ToolCall: { schema: ToolCall, file: "run.ts" },
  GuardrailEvent: { schema: GuardrailEvent, file: "run.ts" },
  Run: { schema: Run, file: "run.ts" },
};
