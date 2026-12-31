import type { CaseResult, CheckName, JudgeOpinion, ProviderReply, ReplayCase } from "../schemas/replay";
import type { BaselineKind } from "../schemas/status";
import { breaking } from "./checks";

interface Evidence {
  replay: ReplayCase;
  baseline: BaselineKind;
  old: ProviderReply | null;
  next: ProviderReply;
  failure: { name: CheckName; note: string } | null;
  opinions: JudgeOpinion[];
}

export function decide({ replay, baseline, old, next, failure, opinions }: Evidence): CaseResult {
  const base = { caseId: replay.id, baseline, old, next, judge: opinions };
  if (failure) {
    return { ...base, verdict: breaking.has(failure.name) ? "broken" : "changed", decidedBy: failure.name, note: failure.note };
  }
  const different = opinions.filter((opinion) => opinion.meaning === "different");
  if (different.length === 0) return { ...base, verdict: "holds", decidedBy: opinions.length ? "judge" : null, note: "" };
  return {
    ...base,
    verdict: different.length === opinions.length ? "changed" : "disputed",
    decidedBy: "judge",
    note: different[0]?.span ?? "",
  };
}

export const notRun = (replay: ReplayCase, note: string, baseline: BaselineKind, old: ProviderReply | null = null): CaseResult => ({
  caseId: replay.id,
  verdict: "not_run",
  decidedBy: null,
  note,
  baseline,
  old,
  next: null,
  judge: [],
});

export function countVerdicts(results: readonly CaseResult[]): Record<CaseResult["verdict"], number> {
  const counts = { holds: 0, changed: 0, broken: 0, disputed: 0, not_run: 0 };
  for (const { verdict } of results) counts[verdict] += 1;
  return counts;
}
