import { caseBySlug } from "./cases";
import type { Migration, Run } from "./schemas/run";
import { latestRun } from "./store/queries";
import { savedRuns } from "./store/saved";

export interface CaseRun {
  run: Run;
  migration: Migration;
  replayed: boolean;
}

export async function caseRun(slug: string): Promise<CaseRun | null> {
  const definition = caseBySlug(slug);
  if (!definition) return null;
  const live = await latestRun("migrate", definition.upstream).catch(() => null);
  if (live?.summary.kind === "migrate") return { run: live, migration: live.summary.migration, replayed: false };
  const saved = (await savedRuns()).find(({ run }) => run.kind === "migrate" && run.subject === definition.upstream)?.run;
  return saved?.summary.kind === "migrate" ? { run: saved, migration: saved.summary.migration, replayed: true } : null;
}

export async function lastRerun(slug: string): Promise<Run | null> {
  const live = await latestRun("rerun", slug).catch(() => null);
  return live ?? (await savedRuns()).find(({ run }) => run.kind === "rerun" && run.subject === slug)?.run ?? null;
}

