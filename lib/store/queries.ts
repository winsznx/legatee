import { and, desc, eq, exists, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { HeirRecord, ShadowPair } from "../schemas/heir";
import type { RejectedParam, SavedAnswer } from "../schemas/replay";
import { Run, TraceEvent, type RunDocument, type RunKind, type RunStatus, type RunSummary } from "../schemas/run";
import type { SeenReroute } from "../schemas/scan";
import { ScheduleSnapshot } from "../schemas/schedule";
import type { Provider } from "../schemas/status";
import type { Payer } from "../guard/spend";
import { db } from "./db";
import * as t from "./schema";

const iso = (value: string) => new Date(value).toISOString();

const toRun = (row: typeof t.runs.$inferSelect): Run =>
  Run.parse({ ...row, startedAt: iso(row.startedAt), finishedAt: row.finishedAt && iso(row.finishedAt) });

export async function createRun(run: Pick<Run, "id" | "kind" | "subject"> & { owner?: string }): Promise<void> {
  await db()
    .insert(t.runs)
    .values({ ...run, status: "queued", startedAt: new Date().toISOString(), summary: { kind: "empty" } });
}

export async function updateRun(
  id: string,
  change: { status?: RunStatus; summary?: RunSummary; error?: string | null; workflowId?: string },
): Promise<void> {
  const finished = change.status && ["succeeded", "failed", "stopped"].includes(change.status);
  await db()
    .update(t.runs)
    .set({ ...change, ...(finished && { finishedAt: new Date().toISOString() }) })
    .where(eq(t.runs.id, id));
}

export async function runOwner(id: string): Promise<string | null> {
  const [row] = await db().select({ owner: t.runs.owner }).from(t.runs).where(eq(t.runs.id, id));
  return row?.owner ?? null;
}

export async function workflowOf(id: string): Promise<string | null> {
  const [row] = await db().select({ workflowId: t.runs.workflowId }).from(t.runs).where(eq(t.runs.id, id));
  return row?.workflowId ?? null;
}

export async function addCost(id: string, usd: number, payer: Payer): Promise<void> {
  await db()
    .update(t.runs)
    .set({ costUsd: sql`${t.runs.costUsd} + ${usd}` })
    .where(eq(t.runs.id, id));
  if (payer === "owner") return;
  const day = new Date().toISOString().slice(0, 10);
  await db()
    .insert(t.spend)
    .values({ day, usd })
    .onConflictDoUpdate({ target: t.spend.day, set: { usd: sql`${t.spend.usd} + ${usd}` } });
}

export async function spentToday(): Promise<number> {
  const [row] = await db()
    .select()
    .from(t.spend)
    .where(eq(t.spend.day, new Date().toISOString().slice(0, 10)));
  return row?.usd ?? 0;
}

export async function addEvents(runId: string, events: TraceEvent[]): Promise<void> {
  if (!events.length) return;
  await db()
    .insert(t.events)
    .values(events.map((event) => ({ runId, kind: event.kind, name: eventName(event), at: event.at, event })));
}

function eventName(event: TraceEvent): string {
  switch (event.kind) {
    case "route":
      return event.data.agent;
    case "record":
      return event.type;
    case "memory":
      return event.data.store;
    case "tool":
      return event.data.tool;
    case "guardrail":
      return event.data.rule;
  }
}

export async function readRun(id: string): Promise<RunDocument | null> {
  const [[row], events] = await Promise.all([
    db().select().from(t.runs).where(eq(t.runs.id, id)),
    db().select({ event: t.events.event }).from(t.events).where(eq(t.events.runId, id)).orderBy(t.events.id),
  ]);
  return row ? { run: toRun(row), events: events.map(({ event }) => TraceEvent.parse(event)) } : null;
}

export const visitorEvents = "visitors";

const byPublicRun = (runId: PgColumn) =>
  exists(
    db()
      .select({ found: sql`1` })
      .from(t.runs)
      .where(and(eq(t.runs.id, runId), isNull(t.runs.owner))),
  );

const publicEvents = (kind: TraceEvent["kind"]) =>
  and(eq(t.events.kind, kind), or(eq(t.events.runId, visitorEvents), byPublicRun(t.events.runId)));

const ownedBy = (owner: string | null) => (owner ? eq(t.runs.owner, owner) : isNull(t.runs.owner));

export async function latestRun(kind: RunKind, subject: string, owner: string | null = null): Promise<Run | null> {
  const [row] = await db()
    .select()
    .from(t.runs)
    .where(and(eq(t.runs.kind, kind), eq(t.runs.subject, subject), eq(t.runs.status, "succeeded"), ownedBy(owner)))
    .orderBy(desc(t.runs.startedAt))
    .limit(1);
  return row ? toRun(row) : null;
}

export async function attempts(kind: RunKind, subject: string): Promise<Run[]> {
  const rows = await db()
    .select()
    .from(t.runs)
    .where(and(eq(t.runs.kind, kind), eq(t.runs.subject, subject), isNull(t.runs.owner)))
    .orderBy(desc(t.runs.startedAt))
    .limit(10);
  return rows.map(toRun);
}

export async function runsOf(subject: string, owner: string): Promise<Run[]> {
  const rows = await db()
    .select()
    .from(t.runs)
    .where(and(eq(t.runs.subject, subject), eq(t.runs.owner, owner)))
    .orderBy(desc(t.runs.startedAt))
    .limit(20);
  return rows.map(toRun);
}

export async function runningScans(): Promise<number> {
  const since = new Date(Date.now() - 2 * 60_000).toISOString();
  const [row] = await db()
    .select({ count: sql<number>`count(*)::int` })
    .from(t.runs)
    .where(and(eq(t.runs.kind, "scan"), eq(t.runs.status, "running"), gte(t.runs.startedAt, since)));
  return row?.count ?? 0;
}

export async function latestEvents(kind: TraceEvent["kind"], limit: number): Promise<{ runId: string; event: TraceEvent }[]> {
  const rows = await db()
    .select({ runId: t.events.runId, event: t.events.event })
    .from(t.events)
    .where(publicEvents(kind))
    .orderBy(desc(t.events.id))
    .limit(limit);
  return rows.map((row) => ({ runId: row.runId, event: TraceEvent.parse(row.event) }));
}

export async function latestEventsPerName(kind: TraceEvent["kind"], perName: number): Promise<{ runId: string; event: TraceEvent }[]> {
  const ranked = db()
    .select({
      runId: t.events.runId,
      event: t.events.event,
      id: t.events.id,
      place: sql<number>`row_number() over (partition by ${t.events.name} order by ${t.events.id} desc)`.as("place"),
    })
    .from(t.events)
    .where(publicEvents(kind))
    .as("ranked");
  const rows = await db().select().from(ranked).where(sql`${ranked.place} <= ${perName}`).orderBy(desc(ranked.id));
  return rows.map((row) => ({ runId: row.runId, event: TraceEvent.parse(row.event) }));
}

export async function countEvents(kind: TraceEvent["kind"]): Promise<{ name: string; count: number }[]> {
  return db()
    .select({ name: t.events.name, count: sql<number>`count(*)::int` })
    .from(t.events)
    .where(publicEvents(kind))
    .groupBy(t.events.name);
}

export async function writesMade(): Promise<{ branches: number; pushes: number }> {
  const branch = sql`${t.events.event}->'data'->'input'->>'branch'`;
  const [row] = await db()
    .select({
      branches: sql<number>`count(*) filter (where ${t.events.name} = 'github.branch')::int`,
      pushes: sql<number>`count(*) filter (where ${t.events.name} = 'github.branch' and ${branch} not like 'legatee/%')::int`,
    })
    .from(t.events)
    .where(publicEvents("tool"));
  return row ?? { branches: 0, pushes: 0 };
}

export async function countRoutedModels(): Promise<{ model: string | null; count: number }[]> {
  const model = sql<string | null>`${t.events.event}->'data'->>'model'`;
  return db()
    .select({ model, count: sql<number>`count(*)::int` })
    .from(t.events)
    .where(publicEvents("route"))
    .groupBy(model);
}

export async function toolLatencies(): Promise<{ tool: string; calls: number; errors: number; p50: number; p95: number }[]> {
  const ms = sql`(${t.events.event}->'data'->>'durationMs')::float`;
  return db()
    .select({
      tool: t.events.name,
      calls: sql<number>`count(*)::int`,
      errors: sql<number>`count(*) filter (where ${t.events.event}->'data'->>'status' = 'error')::int`,
      p50: sql<number>`percentile_cont(0.5) within group (order by ${ms})`,
      p95: sql<number>`percentile_cont(0.95) within group (order by ${ms})`,
    })
    .from(t.events)
    .where(publicEvents("tool"))
    .groupBy(t.events.name)
    .orderBy(t.events.name);
}

export async function sampleRecords(): Promise<{ type: string; runId: string; data: unknown }[]> {
  const rows = await db()
    .selectDistinctOn([t.events.name], { type: t.events.name, runId: t.events.runId, event: t.events.event })
    .from(t.events)
    .where(publicEvents("record"))
    .orderBy(t.events.name, desc(t.events.id));
  return rows.map(({ type, runId, event }) => ({ type, runId, data: event.data }));
}

export async function latestSnapshots(provider: Provider, limit = 2): Promise<ScheduleSnapshot[]> {
  const rows = await db()
    .select({ snapshot: t.snapshots.snapshot })
    .from(t.snapshots)
    .where(eq(t.snapshots.provider, provider))
    .orderBy(desc(t.snapshots.fetchedAt))
    .limit(limit);
  return rows.map(({ snapshot }) => ScheduleSnapshot.parse(snapshot));
}

export async function saveSnapshot(snapshot: ScheduleSnapshot, blobPath: string | null): Promise<void> {
  const { provider, fetchedAt, sha256 } = snapshot;
  await db().insert(t.snapshots).values({ provider, fetchedAt, sha256, blobPath, snapshot }).onConflictDoNothing();
}

export async function baselineFor(repo: string, model: string) {
  const rows = await db()
    .select()
    .from(t.baselines)
    .where(and(eq(t.baselines.repo, repo), eq(t.baselines.model, model)));
  return new Map(rows.map((row) => [row.caseHash, { answer: row.answer, runId: row.runId, savedAt: iso(row.savedAt) }]));
}

export async function saveBaseline(
  repo: string,
  model: string,
  runId: string,
  answers: { hash: string; answer: SavedAnswer }[],
): Promise<void> {
  if (!answers.length) return;
  const savedAt = new Date().toISOString();
  await db()
    .insert(t.baselines)
    .values(answers.map(({ hash, answer }) => ({ repo, model, caseHash: hash, runId, savedAt, answer })))
    .onConflictDoNothing();
}

export async function rejectedParamsFor(models?: string[], runId = ""): Promise<RejectedParam[]> {
  const rows = await db()
    .select()
    .from(t.rejectedParams)
    .where(and(models && inArray(t.rejectedParams.model, models), or(eq(t.rejectedParams.runId, runId), byPublicRun(t.rejectedParams.runId))));
  return rows.map((row) => ({ ...row, learnedAt: iso(row.learnedAt) }));
}

export async function learnRejectedParam(rule: RejectedParam): Promise<void> {
  await db()
    .insert(t.rejectedParams)
    .values(rule)
    .onConflictDoUpdate({ target: [t.rejectedParams.model, t.rejectedParams.param], set: rule });
}

export async function readHeir(slug: string): Promise<{ heir: HeirRecord; owner: string | null; keyHash: string | null } | null> {
  const [row] = await db().select().from(t.heirs).where(eq(t.heirs.slug, slug));
  return row ? { heir: row.heir, owner: row.owner, keyHash: row.keyHash } : null;
}

export async function heirOwner(slug: string): Promise<string | null> {
  const [row] = await db().select({ owner: t.heirs.owner }).from(t.heirs).where(eq(t.heirs.slug, slug));
  return row?.owner ?? null;
}

export async function publicHeirs(): Promise<HeirRecord[]> {
  const rows = await db().select().from(t.heirs).where(isNull(t.heirs.owner)).orderBy(desc(t.heirs.createdAt));
  return rows.map((row) => row.heir);
}

export async function saveHeir(heir: HeirRecord, owner?: string, keyHash?: string): Promise<void> {
  await db()
    .insert(t.heirs)
    .values({ slug: heir.slug, owner, keyHash, createdAt: new Date().toISOString(), heir })
    .onConflictDoUpdate({ target: t.heirs.slug, set: { heir, ...(keyHash && { keyHash }) } });
}

export async function changeHeir(slug: string, change: Partial<HeirRecord>): Promise<void> {
  await db()
    .update(t.heirs)
    .set({ heir: sql`${t.heirs.heir} || ${JSON.stringify(change)}::jsonb` })
    .where(eq(t.heirs.slug, slug));
}

export async function addShadowPairs(heir: string, pairs: ShadowPair[]): Promise<void> {
  const receivedAt = new Date().toISOString();
  await db().insert(t.shadowPairs).values(pairs.map((pair) => ({ heir, receivedAt, pair })));
}

export async function shadowAgreement(heir: string): Promise<{ pairs: number; matched: number }> {
  const [row] = await db()
    .select({
      pairs: sql<number>`count(*)::int`,
      matched: sql<number>`count(*) filter (where (${t.shadowPairs.pair}->>'matched')::boolean)::int`,
    })
    .from(t.shadowPairs)
    .where(eq(t.shadowPairs.heir, heir));
  return row ?? { pairs: 0, matched: 0 };
}

export async function saveProviderKey(runId: string, provider: Provider, sealed: string): Promise<void> {
  await db().insert(t.providerKeys).values({ runId, provider, sealed, savedAt: new Date().toISOString() });
}

export async function readProviderKey(runId: string): Promise<{ provider: string; sealed: string } | null> {
  const [row] = await db().select().from(t.providerKeys).where(eq(t.providerKeys.runId, runId));
  return row ?? null;
}

export async function deleteProviderKey(runId: string): Promise<void> {
  await db().delete(t.providerKeys).where(eq(t.providerKeys.runId, runId));
}

export async function deleteProviderKeysBefore(moment: Date): Promise<void> {
  await db().delete(t.providerKeys).where(lt(t.providerKeys.savedAt, moment.toISOString()));
}

export async function countUse(bucket: string, window: string): Promise<number> {
  const [row] = await db()
    .insert(t.usageCounts)
    .values({ bucket, window, count: 1 })
    .onConflictDoUpdate({
      target: [t.usageCounts.bucket, t.usageCounts.window],
      set: { count: sql`${t.usageCounts.count} + 1` },
    })
    .returning({ count: t.usageCounts.count });
  return row?.count ?? 1;
}

export async function seenReroutes(): Promise<Map<string, SeenReroute>> {
  const rows = await db().select().from(t.reroutes);
  return new Map(
    rows.map(({ asked, answeredBy, seenAt, requestId }) => [asked, { asked, answeredBy, at: iso(seenAt), requestId }]),
  );
}

export async function saveReroute(provider: Provider, seen: SeenReroute, runId: string | null): Promise<void> {
  const { asked, answeredBy, at, requestId } = seen;
  await db()
    .insert(t.reroutes)
    .values({ provider, asked, answeredBy, seenAt: at, requestId, runId })
    .onConflictDoUpdate({ target: [t.reroutes.asked, t.reroutes.answeredBy], set: { seenAt: at, requestId, runId } });
}
