import type { Finding, Inventory, SeenReroute, SnapshotRef } from "../schemas/scan";
import type { ScheduleEntry, ScheduleSnapshot } from "../schemas/schedule";
import { classify } from "../schedule/classify";
import { callKindAt, callSites } from "./callsites";
import type { Inspection } from "./inspect";

export interface ScheduleRead {
  snapshot: ScheduleSnapshot;
  problem: SnapshotRef["problem"];
}

export const entryMap = (reads: readonly ScheduleRead[]): Map<string, ScheduleEntry> =>
  new Map(reads.flatMap(({ snapshot }) => snapshot.entries.map((entry) => [entry.modelId, entry] as const)));

export function buildInventory(
  repo: string,
  inspection: Inspection,
  reads: readonly ScheduleRead[],
  seen: ReadonlyMap<string, SeenReroute>,
  now = new Date(),
): Inventory {
  const entries = entryMap(reads);
  const today = now.toISOString().slice(0, 10);
  const sites = new Map(Object.entries(inspection.texts).map(([file, text]) => [file, callSites(file, text)]));
  const findings = inspection.hits.map(({ modelId, provider, file, line }): Finding => {
    const { status, date, entry, fineTuneBase } = classify(modelId, entries, today);
    return {
      modelId,
      provider: entry?.provider ?? provider,
      status,
      date,
      replacements: entry?.replacements ?? [],
      reroute: entry?.reroute ?? null,
      seen: seen.get(modelId) ?? null,
      fineTuneBase,
      file,
      line,
      call: callKindAt(modelId, line, sites.get(file) ?? []),
    };
  });
  return {
    repo,
    commit: inspection.commit,
    scannedAt: now.toISOString(),
    filesRead: inspection.files.length,
    skipped: inspection.skipped,
    findings,
    snapshots: reads.map(({ snapshot: { provider, url, fetchedAt, sha256 }, problem }) => ({
      provider,
      url,
      fetchedAt,
      sha256,
      problem,
    })),
  };
}

export function countByStatus(findings: readonly Finding[]): Record<Finding["status"], number> {
  const counts = { retired: 0, rerouted: 0, dying: 0, fine: 0, no_successor: 0, unknown: 0 };
  for (const { status } of findings) counts[status] += 1;
  return counts;
}

export function firstToGo(findings: readonly Finding[], today = new Date()): (Finding & { date: string; days: number }) | null {
  const from = today.toISOString().slice(0, 10);
  const [next] = findings
    .flatMap((finding) => (finding.date && finding.date > from && finding.status !== "rerouted" ? [{ ...finding, date: finding.date }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
  return next ? { ...next, days: Math.round((Date.parse(next.date) - Date.parse(from)) / 86_400_000) } : null;
}
