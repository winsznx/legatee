import { sleep } from "workflow";
import type { Pair } from "@/lib/replay/run";
import type { CaseResult } from "@/lib/schemas/replay";
import { keysFor } from "@/lib/pipeline/keys";
import { migrate, prepareCases, replayBefore, type MigrateInput, type Prepared } from "@/lib/pipeline/migrate";
import { checkOut } from "@/lib/pipeline/scan";
import { deleteProviderKey, runOwner, updateRun } from "@/lib/store/queries";
import { traced } from "./trace";

export interface MigrateRequest {
  runId: string;
  repo: string;
  fork: string | null;
  pair: Pair;
  maxIterations: number;
  capUsd: number;
  ownKey: boolean;
  asOwner: boolean;
  waitSeconds: number;
}

export async function migrateWorkflow(request: MigrateRequest) {
  "use workflow";
  if (request.waitSeconds) await sleep(request.waitSeconds * 1000);
  try {
    const input = await checkOutStep(request);
    const prepared = await prepareStep(request, input);
    const before = await replayStep(request, input, prepared);
    await loopStep(request, input, prepared, before);
  } catch (error) {
    await failStep(request.runId, error instanceof Error ? error.message : String(error));
  }
  await forgetKeyStep(request.runId);
}

async function checkOutStep(request: MigrateRequest): Promise<MigrateInput> {
  "use step";
  const { runId, repo, fork, pair, maxIterations, asOwner } = request;
  await updateRun(runId, { status: "running" });
  return traced(runId, request, async (trace) => ({
    repo,
    owner: await runOwner(runId),
    fork,
    pair,
    maxIterations,
    ...(await checkOut(fork ?? repo, trace, { withContext: true, asOwner })),
  }));
}

async function prepareStep(request: MigrateRequest, input: MigrateInput): Promise<Prepared> {
  "use step";
  return traced(request.runId, request, (trace, budget) => prepareCases(input, trace, budget));
}
prepareStep.maxRetries = 0;

async function replayStep(request: MigrateRequest, input: MigrateInput, prepared: Prepared) {
  "use step";
  const keys = await keysFor(request.runId, request.ownKey);
  return traced(request.runId, request, (trace, budget) => replayBefore(input, prepared, keys, trace, budget));
}
replayStep.maxRetries = 0;

async function loopStep(
  request: MigrateRequest,
  input: MigrateInput,
  prepared: Prepared,
  before: { before: CaseResult[]; baselineRun: string | null },
): Promise<void> {
  "use step";
  const { runId, ownKey } = request;
  const keys = await keysFor(runId, ownKey);
  const migration = await traced(runId, request, (trace, budget) => migrate(input, prepared, before, keys, trace, budget));
  await updateRun(runId, { status: "succeeded", summary: { kind: "migrate", migration } });
}
loopStep.maxRetries = 0;

async function failStep(runId: string, error: string): Promise<void> {
  "use step";
  await updateRun(runId, { status: "failed", error });
}

async function forgetKeyStep(runId: string): Promise<void> {
  "use step";
  await deleteProviderKey(runId);
}
