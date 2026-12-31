import { codeStep } from "../agents/router";
import { mapLimit } from "../concurrency";
import type { Budget } from "../guard/spend";
import { migratedCases } from "../migrate/loop";
import { serverKeys } from "../replay/ask";
import { callOnce, replayAll, type Baselines } from "../replay/run";
import type { CaseResult, SavedAnswer } from "../schemas/replay";
import type { Migration } from "../schemas/run";
import type { VerdictKind } from "../schemas/status";
import type { Trace } from "../trace/record";
import { runnerContext } from "./migrate";

export const rerunSize = 5;
const order: Record<VerdictKind, number> = { broken: 0, changed: 1, disputed: 2, holds: 3, not_run: 4 };

export async function rerunCases(migration: Migration, trace: Trace, budget: Budget): Promise<CaseResult[]> {
  const { provider, from, to, after, cases } = migration;
  const chosen = new Set([...after].sort((a, b) => order[a.verdict] - order[b.verdict]).slice(0, rerunSize).map((result) => result.caseId));
  const context = await runnerContext({ pair: { provider, from, to } }, serverKeys(), cases, trace, budget);
  const original = cases.filter((replay) => chosen.has(replay.id));
  const moved = migratedCases(migration).filter((replay) => chosen.has(replay.id));
  trace.route(codeStep("Runner", "Call both models again", { message: `${original.length} cases on ${from} and ${to}` }));

  const fresh = new Map<string, SavedAnswer>();
  await mapLimit(original, rerunSize, async (replay) => {
    const reply = await callOnce(context, from, replay);
    if (!reply.error) fresh.set(replay.id, reply);
  });
  const saved = new Map(after.map((result) => [result.caseId, result.old]));
  const baselines: Baselines = new Map(
    moved.flatMap((replay) => {
      const answer = fresh.get(replay.id) ?? saved.get(replay.id);
      return answer ? [[replay.hash, { answer, runId: trace.runId }] as const] : [];
    }),
  );
  const results = await replayAll(context, moved, baselines, false);
  return results.map((result) => ({ ...result, baseline: fresh.has(result.caseId) ? "paired" : result.baseline }));
}
