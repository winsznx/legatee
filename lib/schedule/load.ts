import type { SnapshotRef } from "../schemas/scan";
import type { ScheduleChange } from "../schemas/run";
import type { ScheduleSnapshot } from "../schemas/schedule";
import { Provider, type StatusKind } from "../schemas/status";
import { latestRun, latestSnapshots, seenReroutes } from "../store/queries";
import { savedSnapshots } from "../store/saved";
import { classify } from "./classify";
import { changesBetween } from "./snapshot";

export interface ScheduleRow {
  modelId: string;
  status: StatusKind;
  date: string | null;
  replacement: string;
  route: { target: string; since: string | null } | null;
  seenAt: string | null;
}

export interface LoadedSchedule {
  snapshot: ScheduleSnapshot;
  rows: ScheduleRow[];
  problem: SnapshotRef["problem"];
}

const staleAfter = 26 * 60 * 60_000;

function rowsOf(snapshot: ScheduleSnapshot, seen: ReadonlyMap<string, { at: string }>): ScheduleRow[] {
  const entries = new Map(snapshot.entries.map((entry) => [entry.modelId, entry]));
  const today = new Date().toISOString().slice(0, 10);
  return snapshot.entries
    .map((entry) => {
      const { status, date } = classify(entry.modelId, entries, today);
      return { modelId: entry.modelId, status, date, replacement: entry.replacements.join(", "), route: entry.reroute, seenAt: seen.get(entry.modelId)?.at ?? null };
    })
    .sort((a, b) => Number(!a.date) - Number(!b.date) || upcomingFirst(a.date, b.date, today) || a.modelId.localeCompare(b.modelId));
}

function upcomingFirst(a: string | null, b: string | null, today: string): number {
  if (!a || !b) return 0;
  const [soonA, soonB] = [a >= today, b >= today];
  if (soonA !== soonB) return soonA ? -1 : 1;
  return soonA ? a.localeCompare(b) : b.localeCompare(a);
}

async function read() {
  const [pairs, seen, run] = await Promise.all([
    Promise.all(Provider.options.map((provider) => latestSnapshots(provider, 2))),
    seenReroutes(),
    latestRun("schedule", "schedules"),
  ]);
  const lists = pairs.flatMap(([snapshot]) =>
    snapshot
      ? [{ snapshot, rows: rowsOf(snapshot, seen), problem: Date.now() - Date.parse(snapshot.fetchedAt) > staleAfter ? ("changed_shape" as const) : null }]
      : [],
  );
  const changes: ScheduleChange[] = pairs.flatMap(([now, before]) => (now && before ? changesBetween(before, now) : []));
  const since = run?.summary.kind === "schedule" ? run.summary.since : (pairs.flatMap(([, before]) => before?.fetchedAt ?? []).sort()[0] ?? null);
  return { lists, changes, since, replayed: false };
}

export async function loadSchedules() {
  const live = await read().catch(() => null);
  if (live?.lists.length) return live;
  const saved = await savedSnapshots();
  return { lists: saved.map((snapshot) => ({ snapshot, rows: rowsOf(snapshot, new Map()), problem: null })), changes: [], since: null, replayed: true };
}
