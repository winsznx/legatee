import { hasBlob, putPrivate } from "../store/files";
import { latestSnapshots, saveSnapshot } from "../store/queries";
import type { ScheduleChange } from "../schemas/run";
import type { ScheduleEntry, ScheduleSnapshot } from "../schemas/schedule";
import { Provider } from "../schemas/status";
import type { ScheduleRead } from "../scan/inventory";
import type { Trace } from "../trace/record";
import { codeStep } from "../agents/router";
import { ScheduleShapeError } from "./markdown";
import { readSchedule, ScheduleFetchError, scheduleUrls } from "./sources";

const fresh = 60 * 60_000;

export async function currentSchedules(trace: Trace, { force = false } = {}): Promise<ScheduleRead[]> {
  const reads = await Promise.all(Provider.options.map((provider) => currentSchedule(provider, trace, force)));
  trace.route(codeStep("Registrar", "Read the schedules"));
  return reads;
}

async function currentSchedule(provider: Provider, trace: Trace, force: boolean): Promise<ScheduleRead> {
  const [last] = await latestSnapshots(provider, 1);
  if (last && !force && Date.now() - Date.parse(last.fetchedAt) < fresh) {
    trace.memory({ action: "read", store: "snapshots", detail: `Used the ${provider} snapshot ${last.sha256.slice(0, 12)}.`, count: last.entries.length, fromRun: null });
    return { snapshot: last, problem: null };
  }
  try {
    const { snapshot, page } = await trace.tool("schedule.fetch", { url: scheduleUrls[provider] }, () => readSchedule(provider), {
      preview: ({ snapshot: read }) => `${read.entries.length} rows, sha256 ${read.sha256}`,
    });
    const path = hasBlob()
      ? await trace.tool("blob.put", { path: `schedules/${provider}/${snapshot.sha256}.md` }, () =>
          putPrivate(`schedules/${provider}/${snapshot.sha256}.md`, page, "text/markdown"),
        )
      : null;
    await saveSnapshot(snapshot, path);
    trace.memory({ action: "write", store: "snapshots", detail: `Saved the ${provider} snapshot ${snapshot.sha256.slice(0, 12)}.`, count: snapshot.entries.length, fromRun: null });
    trace.record("ScheduleSnapshot", { ...snapshot, entries: snapshot.entries.slice(0, 5), rows: snapshot.entries.length });
    return { snapshot, problem: null };
  } catch (error) {
    const known = error instanceof ScheduleShapeError ? "changed_shape" : isUnreachable(error) ? "unreachable" : null;
    if (!known || !last) throw error;
    return { snapshot: last, problem: known };
  }
}

const isUnreachable = (error: unknown) =>
  error instanceof ScheduleFetchError || error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError");

const routeOf = (entry: ScheduleEntry) => (entry.reroute ? `${entry.reroute.target}${entry.reroute.since ? ` since ${entry.reroute.since}` : ""}` : null);

export function changesBetween(before: ScheduleSnapshot, after: ScheduleSnapshot): ScheduleChange[] {
  const old = new Map(before.entries.map((entry) => [entry.modelId, entry]));
  const fresh = new Map(after.entries.map((entry) => [entry.modelId, entry]));
  const { provider } = after;
  const changes: ScheduleChange[] = [];
  for (const [modelId, entry] of fresh) {
    const was = old.get(modelId);
    if (!was) changes.push({ provider, modelId, change: "added", before: null, after: entry.shutdownDate ?? entry.state });
    else {
      if (was.shutdownDate !== entry.shutdownDate) changes.push({ provider, modelId, change: "date", before: was.shutdownDate, after: entry.shutdownDate });
      if (was.state !== entry.state) changes.push({ provider, modelId, change: "status", before: was.state, after: entry.state });
      if (routeOf(was) !== routeOf(entry)) changes.push({ provider, modelId, change: "route", before: routeOf(was), after: routeOf(entry) });
    }
  }
  for (const [modelId, entry] of old) {
    if (!fresh.has(modelId)) changes.push({ provider, modelId, change: "removed", before: entry.shutdownDate ?? entry.state, after: null });
  }
  return changes;
}
