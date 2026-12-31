import { AgentBlockedError } from "../agents/model";
import { draftPrompts } from "../agents/drafter";
import { codeStep } from "../agents/router";
import { SpendCapError } from "../guard/spend";
import { renderCase, type CaseSet } from "../replay/cases";
import { replayAll, type Baselines, type RunnerContext } from "../replay/run";
import { countVerdicts } from "../replay/verdict";
import type { CallSite } from "../scan/callsites";
import type { CallTemplate, CaseResult, MigrationPatch, ReplayCase } from "../schemas/replay";
import { applyPatch, diffOf, overBudget, type Files } from "./patch";
import { removeRejected } from "./params";

export interface LoopInput {
  files: Files;
  sites: readonly CallSite[];
  set: Pick<CaseSet, "templates" | "cases">;
  before: CaseResult[];
  ids: MigrationPatch["ids"];
  maxIterations: number;
}

export interface LoopResult {
  patch: MigrationPatch;
  after: CaseResult[];
  diff: string;
  files: Record<string, string>;
  iterations: number;
  stopped: string | null;
}

const needsWork = (result: CaseResult) => result.verdict === "changed" || result.verdict === "broken";

const edited = (template: CallTemplate, edits: MigrationPatch["prompts"]): CallTemplate =>
  edits
    .filter((edit) => edit.file === template.source.file)
    .reduce(
      (current, edit) => ({
        ...current,
        system: current.system.replace(edit.before, () => edit.after),
        user: current.user.replace(edit.before, () => edit.after),
      }),
      template,
    );

export async function migrationLoop(context: RunnerContext, input: LoopInput): Promise<LoopResult> {
  const { trace, pair, budget, rejected } = context;
  const { files, sites, set, before, ids, maxIterations } = input;
  const rules = [...rejected.values()].filter((rule) => rule.model === pair.to);
  const patch: MigrationPatch = { ids, parameters: removeRejected(sites, files, rules), prompts: [] };
  const oldAnswers: Baselines = new Map(
    before.flatMap((result) => {
      const replay = set.cases.find(({ id }) => id === result.caseId);
      return result.old && replay ? [[replay.id, { answer: result.old, runId: trace.runId }] as const] : [];
    }),
  );
  const kinds = new Map(before.map((result) => [result.caseId, result.baseline]));
  let templates = set.templates;
  let results = await retryRejected(context, set.cases, before, oldAnswers);
  let iterations = 0;
  let stopped: string | null = null;

  const dropped = new Map<number, string[]>();
  const failingIn = (index: number) =>
    results.filter(needsWork).flatMap((result) => {
      const replay = set.cases.find(({ id }) => id === result.caseId);
      return replay?.template === index ? [{ replay, result }] : [];
    });

  while (results.some(needsWork) && iterations < maxIterations && !stopped) {
    iterations += 1;
    try {
      const current = applyPatch(files, patch, pair.from, pair.to).files;
      const drafts = await Promise.all(
        templates.map(async (template, index) => {
          const failing = failingIn(index);
          if (!failing.length) return { index, prompts: [] };
          const source = current[template.source.file] ?? "";
          return { index, prompts: await draftPrompts(template, failing, source, dropped.get(index) ?? [], trace, budget) };
        }),
      );
      const proposed = drafts.filter(({ prompts }) => prompts.length > 0);
      if (!proposed.length) {
        stopped = "The Drafter found no prompt edit that would help.";
        break;
      }
      for (const { index, prompts } of proposed) {
        const trial: MigrationPatch = { ...patch, prompts: [...patch.prompts, ...prompts] };
        const applied = applyPatch(files, trial, pair.from, pair.to);
        const over = overBudget(diffOf(files, applied.files));
        for (const refusal of applied.refusals) trace.guardrail(refusal);
        if (over) trace.guardrail({ rule: "diff_budget", subject: pair.from, reason: over });
        if (over || applied.refusals.length) {
          stopped = over ?? "An edit was refused.";
          break;
        }
        const trialTemplates = templates.map((template, at) => (at === index ? edited(template, prompts) : template));
        const again = set.cases.filter((replay) => replay.template === index).map((replay) => rerender(replay, trialTemplates));
        const baselines: Baselines = new Map(
          again.flatMap((replay) => {
            const saved = oldAnswers.get(replay.id);
            return saved ? [[replay.hash, saved] as const] : [];
          }),
        );
        const rerun = (await replayAll(context, again, baselines, false)).map((result) => ({
          ...result,
          baseline: kinds.get(result.caseId) ?? result.baseline,
        }));
        const touched = new Set(rerun.map((result) => result.caseId));
        const earlier = results.filter((result) => touched.has(result.caseId));
        const [was, now] = [countVerdicts(earlier).holds, countVerdicts(rerun).holds];
        const ran = new Set(earlier.filter((result) => result.verdict !== "not_run").map((result) => result.caseId));
        const lost = rerun.some((result) => result.verdict === "not_run" && ran.has(result.caseId));
        const kept = now > was && !lost;
        const { file, line } = trialTemplates[index]?.source ?? { file: "", line: 0 };
        trace.route(
          codeStep("Drafter", `Round ${iterations}, ${file}:${line}`, {
            rule: "An edit is kept only when more cases hold with it than without it.",
            message: `${was} of ${rerun.length} held before, ${now} after. ${kept ? "Kept." : "Dropped."}`,
          }),
        );
        if (kept) {
          const replaced = new Map(rerun.map((result) => [result.caseId, result]));
          patch.prompts = trial.prompts;
          templates = trialTemplates;
          results = results.map((result) => replaced.get(result.caseId) ?? result);
        } else {
          dropped.set(index, [...(dropped.get(index) ?? []), ...prompts.map((edit) => `${edit.after} (${was} held before, ${now} after)`)]);
        }
      }
    } catch (error) {
      if (error instanceof SpendCapError) {
        trace.guardrail({ rule: "spend", subject: error.scope, reason: `Stopped the migration loop: ${error.message}.` });
        stopped = `${error.message}.`;
      } else if (error instanceof AgentBlockedError) stopped = `The Drafter was blocked: ${error.message}`;
      else throw error;
    }
  }
  if (!stopped && results.some(needsWork)) stopped = `Iteration cap of ${maxIterations} reached.`;

  const final = await trace.tool(
    "files.patch",
    { from: pair.from, to: pair.to, files: Object.keys(files).length },
    async () => {
      const applied = applyPatch(files, patch, pair.from, pair.to);
      return { ...applied, diff: diffOf(files, applied.files) };
    },
    { preview: ({ diff }) => diff },
  );
  for (const refusal of final.refusals) trace.guardrail(refusal);
  const over = overBudget(final.diff);
  if (over) {
    trace.guardrail({ rule: "diff_budget", subject: pair.from, reason: over });
    stopped = over;
  }
  return { patch, after: results, diff: final.diff, files: final.files, iterations, stopped };
}

async function retryRejected(context: RunnerContext, cases: readonly ReplayCase[], before: CaseResult[], oldAnswers: Baselines): Promise<CaseResult[]> {
  const { pair, rejected, trace } = context;
  const refused = new Set(before.filter(({ next }) => next?.status === 400).map(({ caseId }) => caseId));
  const again = cases.filter(({ id, params }) => refused.has(id) && Object.keys(params).some((name) => rejected.has(`${pair.to}:${name}`)));
  if (!again.length) return before;
  trace.route(codeStep("Runner", "Run the refused cases again", { message: `${again.length} cases, without the parameters ${pair.to} rejects` }));
  const baselines: Baselines = new Map(
    again.flatMap(({ id, hash }) => {
      const saved = oldAnswers.get(id);
      return saved ? [[hash, saved] as const] : [];
    }),
  );
  const rerun = new Map((await replayAll(context, again, baselines, false)).map((result) => [result.caseId, result]));
  return before.map((result) => {
    const fresh = rerun.get(result.caseId);
    return fresh && fresh.verdict !== "not_run" ? { ...fresh, baseline: result.baseline } : result;
  });
}

function rerender(replay: ReplayCase, templates: readonly CallTemplate[]): ReplayCase {
  const template = templates[replay.template];
  if (!template) return replay;
  return renderCase(template, replay.template, replay.id, replay.values, replay);
}

export function migratedCases({ templates, cases, patch }: Pick<CaseSet, "templates" | "cases"> & { patch: MigrationPatch }): ReplayCase[] {
  const moved = templates.map((template) => edited(template, patch.prompts));
  return cases.map((replay) => rerender(replay, moved));
}
