import { bigserial, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { HeirRecord, ShadowPair } from "../schemas/heir";
import type { RunSummary, TraceEvent } from "../schemas/run";
import type { SavedAnswer } from "../schemas/replay";
import type { ScheduleSnapshot } from "../schemas/schedule";

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });

export const snapshots = pgTable(
  "snapshots",
  {
    provider: text().notNull(),
    fetchedAt: at("fetched_at").notNull(),
    sha256: text().notNull(),
    blobPath: text("blob_path"),
    snapshot: jsonb().$type<ScheduleSnapshot>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.provider, table.fetchedAt] })],
);

export const runs = pgTable(
  "runs",
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    subject: text().notNull(),
    status: text().notNull(),
    owner: text(),
    workflowId: text("workflow_id"),
    startedAt: at("started_at").notNull(),
    finishedAt: at("finished_at"),
    costUsd: doublePrecision("cost_usd").notNull().default(0),
    summary: jsonb().$type<RunSummary>().notNull(),
    error: text(),
  },
  (table) => [index("runs_subject").on(table.subject, table.startedAt), index("runs_kind").on(table.kind, table.startedAt)],
);

export const events = pgTable(
  "events",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    runId: text("run_id").notNull(),
    kind: text().notNull(),
    name: text().notNull(),
    at: at("at").notNull(),
    event: jsonb().$type<TraceEvent>().notNull(),
  },
  (table) => [index("events_run").on(table.runId, table.id), index("events_kind").on(table.kind, table.id)],
);

export const baselines = pgTable(
  "baselines",
  {
    repo: text().notNull(),
    model: text().notNull(),
    caseHash: text("case_hash").notNull(),
    runId: text("run_id").notNull(),
    savedAt: at("saved_at").notNull(),
    answer: jsonb().$type<SavedAnswer>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.repo, table.model, table.caseHash] })],
);

export const rejectedParams = pgTable(
  "rejected_params",
  {
    model: text().notNull(),
    param: text().notNull(),
    status: integer().notNull(),
    message: text().notNull(),
    learnedAt: at("learned_at").notNull(),
    runId: text("run_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.model, table.param] })],
);

export const heirs = pgTable("heirs", {
  slug: text().primaryKey(),
  owner: text(),
  createdAt: at("created_at").notNull(),
  keyHash: text("key_hash"),
  heir: jsonb().$type<HeirRecord>().notNull(),
});

export const shadowPairs = pgTable(
  "shadow_pairs",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    heir: text().notNull(),
    receivedAt: at("received_at").notNull(),
    pair: jsonb().$type<ShadowPair>().notNull(),
  },
  (table) => [index("shadow_heir").on(table.heir, table.id)],
);

export const providerKeys = pgTable("provider_keys", {
  runId: text("run_id").primaryKey(),
  provider: text().notNull(),
  sealed: text().notNull(),
  savedAt: at("saved_at").notNull(),
});

export const usageCounts = pgTable(
  "usage_counts",
  { bucket: text().notNull(), window: text().notNull(), count: integer().notNull() },
  (table) => [primaryKey({ columns: [table.bucket, table.window] })],
);

export const spend = pgTable("spend", { day: date({ mode: "string" }).primaryKey(), usd: doublePrecision().notNull() });

export const reroutes = pgTable(
  "reroutes",
  {
    asked: text().notNull(),
    answeredBy: text("answered_by").notNull(),
    provider: text().notNull(),
    seenAt: at("seen_at").notNull(),
    requestId: text("request_id"),
    runId: text("run_id"),
  },
  (table) => [uniqueIndex("reroutes_pair").on(table.asked, table.answeredBy)],
);
