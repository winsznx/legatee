import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { caseDefinitions } from "../lib/cases";
import { standInRivals } from "../lib/heir/rivals";
import { countParity, missesOf, percentile } from "../lib/heir/parity";
import { countVerdicts } from "../lib/replay/verdict";
import type { RunDocument } from "../lib/schemas/run";
import { savedHeirs, savedRuns } from "../lib/store/saved";

const file = join(import.meta.dirname, "..", "data", "evidence.json");
const AgentCall = z.object({ agent: z.string(), model: z.string() });

function stepsOf({ run, events }: RunDocument) {
  const steps = events.flatMap((event) => (event.kind === "route" ? [event.data] : []));
  return {
    costUsd: run.costUsd,
    seconds: run.finishedAt ? Math.round((Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000) : null,
    steps: steps.length,
    stepsWithoutModel: steps.filter((step) => step.model === null).length,
  };
}

function caseOf(document: RunDocument) {
  const { run } = document;
  if (run.summary.kind !== "migrate") return [];
  const { migration } = run.summary;
  const definition = caseDefinitions.find(({ upstream }) => upstream === migration.repo);
  if (!definition) return [];
  const generated = migration.cases.filter(({ origin }) => origin === "generated").length;
  return [
    {
      slug: definition.slug,
      repo: migration.repo,
      licence: definition.licence,
      commit: migration.inventory.commit,
      from: migration.from,
      to: migration.to,
      run: run.id,
      startedAt: run.startedAt,
      modelIds: migration.inventory.findings.length,
      cases: { repo: migration.cases.length - generated, generated },
      baseline: migration.baseline,
      baselineRun: migration.baselineRun,
      before: countVerdicts(migration.before),
      after: countVerdicts(migration.after),
      open: migration.after.filter(({ verdict }) => verdict !== "holds").map(({ caseId, verdict, decidedBy, note }) => ({ caseId, verdict, decidedBy, note })),
      unchecked: migration.unchecked,
      stopped: migration.stopped,
      pull: migration.pull,
      ...stepsOf(document),
    },
  ];
}

function agentsOf(documents: RunDocument[]) {
  const calls = documents.flatMap(({ events }) =>
    events.flatMap((event) => {
      if (event.kind !== "tool" || !["agent.ask", "judge.compare"].includes(event.data.tool)) return [];
      const { agent, model } = AgentCall.parse(event.data.input);
      return [{ name: `${agent} on ${model}`, ...event.data }];
    }),
  );
  return Object.entries(Object.groupBy(calls, ({ name }) => name)).map(([name, group = []]) => {
    const answered = group.filter(({ status }) => status !== "error");
    const times = answered.map(({ durationMs }) => durationMs);
    return {
      name,
      calls: group.length,
      answeredInSchema: answered.length,
      p50Ms: percentile(times, 0.5),
      p95Ms: percentile(times, 0.95),
      costUsd: group.reduce((sum, { costUsd }) => sum + (costUsd ?? 0), 0),
    };
  });
}

const evidence = z.record(z.string(), z.unknown()).parse(JSON.parse(await readFile(file, "utf8")));
const [runs, heirs] = await Promise.all([savedRuns(), savedHeirs()]);
const latest = runs.flatMap(caseOf).filter(({ slug }, index, all) => all.findIndex((other) => other.slug === slug) === index);

const standIn = heirs.find((heir) => heir.standIn);
const intents = new Set(standIn?.testament.map(({ label }) => label?.toLowerCase()));

const built = {
  ...evidence,
  cases: latest,
  heirs: heirs.map((heir) => ({
    slug: heir.slug,
    label: heir.standIn ? "Stand-in" : null,
    oldModel: heir.oldModel,
    run: heir.runId,
    heldOut: { rows: heir.testament.length, sha256: heir.heldOutSha256, recordedFrom: heir.testament[0]?.recordedAt, recordedTo: heir.testament.at(-1)?.recordedAt },
    training: heir.training,
    trainer: heir.trainer,
    timeline: heir.timeline,
    ...countParity(heir.parity),
    misses: missesOf(heir.parity).map(({ row }) => row),
    serving: heir.serving,
    pull: heir.pull,
  })),
  standInRivals: standIn && {
    ...(await standInRivals(standIn.testament)),
    heirAnswersOutsideTheIntents: standIn.parity.filter(({ heir }) => !intents.has(heir.toLowerCase())).length,
  },
  agents: agentsOf(runs),
  failedRuns: runs.filter(({ run }) => run.status === "failed").map(({ run }) => ({ run: run.id, kind: run.kind, error: run.error })),
};
await writeFile(file, `${JSON.stringify(built, null, 2)}\n`);
process.stdout.write(`${latest.length} cases, ${heirs.length} heirs, ${built.agents.length} agents\n`);
