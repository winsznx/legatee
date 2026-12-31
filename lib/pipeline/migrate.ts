import { codeStep } from "../agents/router";
import { providerNames } from "../format";
import { Budget } from "../guard/spend";
import { migrationLoop } from "../migrate/loop";
import { idEdits } from "../migrate/patch";
import type { ProviderKeys } from "../replay/ask";
import { buildCases, sitesFor } from "../replay/cases";
import { replayAll, type Pair, type RunnerContext } from "../replay/run";
import { searchIsRefused, searchRefused } from "../replay/search";
import { searchTool } from "../providers/google";
import type { CallTemplate, RejectedParam, ReplayCase } from "../schemas/replay";
import type { Migration, UncheckedSite } from "../schemas/run";
import type { Inventory } from "../schemas/scan";
import type { BaselineKind } from "../schemas/status";
import { baselineFor, latestRun, learnRejectedParam, rejectedParamsFor, saveBaseline, saveReroute } from "../store/queries";
import type { Trace } from "../trace/record";

export interface MigrateInput {
  repo: string;
  fork: string | null;
  pair: Pair;
  inventory: Inventory;
  texts: Record<string, string>;
  context: Record<string, string>;
  maxIterations: number;
}

export type Prepared = Awaited<ReturnType<typeof prepareCases>>;

export async function prepareCases(input: MigrateInput, trace: Trace, budget: Budget) {
  const { repo, pair, texts, context } = input;
  const last = await latestRun("migrate", repo);
  const previous = last?.summary.kind === "migrate" && last.summary.migration.from === pair.from ? last.summary.migration : null;
  const set = await buildCases(pair.provider, texts, context, previous, trace, budget);
  if (last && set.reused) {
    trace.memory({ action: "read", store: "baseline", detail: `Reused ${set.reused} cases whose hashes hadn't changed.`, count: set.reused, fromRun: last.id });
  }
  for (const replay of set.cases) trace.record("ReplayCase", replay);
  return { set, previousRun: set.reused ? (last?.id ?? null) : null };
}

export async function runnerContext(input: Pick<MigrateInput, "pair">, keys: ProviderKeys, cases: readonly ReplayCase[], trace: Trace, budget: Budget): Promise<RunnerContext> {
  const { pair } = input;
  const rules = await rejectedParamsFor([pair.from, pair.to]);
  return {
    pair,
    keys,
    trace,
    budget,
    withoutSearch: await searchIsRefused(pair, keys, cases, trace),
    rejected: new Map(rules.map((rule) => [`${rule.model}:${rule.param}`, rule])),
    onRejected: (rule: RejectedParam) => learnRejectedParam(rule),
    onReroute: (seen) => saveReroute(pair.provider, seen, trace.runId),
  };
}

export async function replayBefore(input: MigrateInput, prepared: Prepared, keys: ProviderKeys, trace: Trace, budget: Budget) {
  const { repo, pair, inventory } = input;
  const { set } = prepared;
  const context = await runnerContext(input, keys, set.cases, trace, budget);
  const applied = [...context.rejected.values()].filter((rule) => rule.runId !== trace.runId);
  for (const rule of applied) {
    trace.memory({ action: "read", store: "rejected_params", detail: `Applied a known rule: ${rule.model} rejects \`${rule.param}\`.`, count: 1, fromRun: rule.runId });
  }
  const saved = await baselineFor(repo, pair.from);
  const used = set.cases.filter((replay) => saved.has(replay.hash));
  const baselineRun = used[0] ? (saved.get(used[0].hash)?.runId ?? null) : null;
  if (baselineRun) {
    trace.memory({ action: "read", store: "baseline", detail: `Read the baseline for ${pair.from} saved by run ${baselineRun}.`, count: used.length, fromRun: baselineRun });
  }
  const retired = inventory.findings.some((finding) => finding.modelId === pair.from && finding.status === "retired");
  trace.route(codeStep("Runner", "Replay on both models", { message: `${set.cases.length} cases on ${pair.from} and ${pair.to}` }));
  const before = await replayAll(context, set.cases, saved, !retired);
  const fresh = before.flatMap((result) => {
    const replay = set.cases.find(({ id }) => id === result.caseId);
    return replay && result.old && result.baseline === "paired" ? [{ hash: replay.hash, answer: result.old }] : [];
  });
  await saveBaseline(repo, pair.from, trace.runId, fresh);
  if (fresh.length) {
    trace.memory({ action: "write", store: "baseline", detail: `Saved ${fresh.length} answers from ${pair.from}.`, count: fresh.length, fromRun: null });
  }
  return { before, baselineRun };
}

const searchSites = (templates: readonly CallTemplate[], to: string): UncheckedSite[] =>
  templates.flatMap(({ source, tools }) => (tools.some((tool) => tool.name === searchTool) ? [{ source, reason: searchRefused(to) }] : []));

export async function migrate(
  input: MigrateInput,
  prepared: Prepared,
  { before, baselineRun }: Awaited<ReturnType<typeof replayBefore>>,
  keys: ProviderKeys,
  trace: Trace,
  budget: Budget,
): Promise<Migration> {
  const { repo, fork, pair, inventory, texts, maxIterations } = input;
  const { set } = prepared;
  const context = await runnerContext(input, keys, set.cases, trace, budget);
  const loop = await trace.tool(
    "files.patch",
    { from: pair.from, to: pair.to, files: Object.keys(texts).length },
    () =>
      migrationLoop(context, {
        files: texts,
        sites: sitesFor(pair.provider, texts),
        set,
        before,
        ids: idEdits(inventory.findings, texts, pair.from, pair.to),
        maxIterations,
      }),
    { preview: (result) => result.diff },
  );
  trace.record("MigrationPatch", loop.patch);
  const baseline = (["paired", "recorded", "none"] satisfies BaselineKind[]).find((kind) => before.some((result) => result.baseline === kind)) ?? "none";
  const unrunnable = keys[pair.provider] ? null : `No ${providerNames[pair.provider]} key was set for this run.`;
  if (unrunnable) trace.guardrail({ rule: "unverified", subject: pair.to, reason: `${unrunnable} The move to ${pair.to} is listed, not tested.` });
  return {
    repo,
    fork,
    provider: pair.provider,
    from: pair.from,
    to: pair.to,
    baseline,
    inventory,
    templates: set.templates,
    cases: set.cases,
    unchecked: [...set.unchecked, ...(context.withoutSearch ? searchSites(set.templates, pair.to) : [])],
    before,
    after: loop.after,
    patch: loop.patch,
    diff: loop.diff,
    rejected: [...context.rejected.values()].filter((rule) => rule.model === pair.to),
    iterations: loop.iterations,
    stopped: loop.stopped ?? unrunnable,
    reusedCases: set.reused,
    baselineRun,
    pull: null,
  };
}
