import { sleep } from "workflow";
import { keysFor } from "@/lib/pipeline/keys";
import {
  checkTraining,
  checkTrainingFile,
  compareChunk,
  fetchCheckpoint,
  finishHeir,
  hostReady,
  HeirStopped,
  launchTraining,
  recordHeldOut,
  sendToHost,
  startTraining,
  type HeirRequest,
} from "@/lib/pipeline/heir";
import { siteUrl } from "@/lib/site";
import { changeHeir, deleteProviderKey, updateRun } from "@/lib/store/queries";
import { HeirUnreachableError } from "@/lib/providers/heir";
import { FatalError, RetryableError } from "workflow";
import { traced } from "./trace";

const readyPolls = 60;

export async function heirWorkflow(request: HeirRequest) {
  "use workflow";
  try {
    await testamentStep(request);
    await trainingFileStep(request);
    let trainerRunId = request.attachTo?.runId ?? null;
    if (!trainerRunId) {
      const datasetId = await uploadStep(request);
      while (!(trainerRunId = await launchStep(request, datasetId))) await sleep("10s");
    }
    while (!(await pollStep(request, trainerRunId))) await sleep("30s");
    await downloadStep(request, trainerRunId);
    await loadStep(request);
    for (let asked = 0; !(await readyStep(request)); asked += 1) {
      if (asked === readyPolls) throw new Error("The heir host didn't come back with the new adapter.");
      await sleep("10s");
    }
    for (let row = 0; row >= 0; ) row = await compareStep(request, row);
    await finishStep(request);
  } catch (error) {
    await failStep(request, error instanceof Error ? error.message : String(error));
  }
  await forgetKeyStep(request.runId);
}

async function stopping<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HeirStopped) throw new FatalError(error.message);
    throw error;
  }
}

async function testamentStep(request: HeirRequest): Promise<void> {
  "use step";
  await updateRun(request.runId, { status: "running", summary: { kind: "heir", slug: request.slug } });
  const { openai } = await keysFor(request.runId, request.ownKey);
  await stopping(() => traced(request.runId, request, (trace, budget) => recordHeldOut(request, openai, trace, budget)));
}
testamentStep.maxRetries = 1;

async function trainingFileStep(request: HeirRequest): Promise<void> {
  "use step";
  await stopping(() => traced(request.runId, request, (trace) => checkTrainingFile(request, trace)));
}

async function uploadStep(request: HeirRequest): Promise<string> {
  "use step";
  await updateRun(request.runId, { status: "waiting" });
  return stopping(() => traced(request.runId, request, (trace) => startTraining(request, trace)));
}
uploadStep.maxRetries = 1;

async function launchStep(request: HeirRequest, datasetId: string): Promise<string | null> {
  "use step";
  return stopping(() => traced(request.runId, request, (trace) => launchTraining(request, datasetId, trace)));
}

async function pollStep(request: HeirRequest, trainerRunId: string): Promise<boolean> {
  "use step";
  const run = await stopping(() => traced(request.runId, request, (trace) => checkTraining(request.slug, trainerRunId, trace)));
  if (run.status === "failed" || run.status === "cancelled") throw new FatalError(run.error ?? `The training run was ${run.status}.`);
  return run.status === "succeeded" && run.downloadable;
}

async function downloadStep(request: HeirRequest, trainerRunId: string): Promise<void> {
  "use step";
  await updateRun(request.runId, { status: "running" });
  await stopping(() => traced(request.runId, request, (trace) => fetchCheckpoint(request.slug, trainerRunId, trace)));
}

async function loadStep(request: HeirRequest): Promise<void> {
  "use step";
  await stopping(() => traced(request.runId, request, (trace) => sendToHost(request, trace, siteUrl())));
}

async function readyStep(request: HeirRequest): Promise<boolean> {
  "use step";
  return stopping(() => traced(request.runId, request, (trace) => hostReady(request, trace)));
}
readyStep.maxRetries = 5;

async function compareStep(request: HeirRequest, from: number): Promise<number> {
  "use step";
  try {
    return await traced(request.runId, request, (trace, budget) => compareChunk(request, from, trace, budget));
  } catch (error) {
    if (error instanceof HeirUnreachableError) throw new RetryableError(error.message, { retryAfter: "30s" });
    throw error;
  }
}
compareStep.maxRetries = 10;

async function finishStep(request: HeirRequest): Promise<void> {
  "use step";
  await traced(request.runId, request, (trace) => finishHeir(request.slug, trace));
  await updateRun(request.runId, { status: "succeeded" });
}

async function failStep({ runId, slug }: HeirRequest, error: string): Promise<void> {
  "use step";
  await changeHeir(slug, { state: "failed", error });
  await updateRun(runId, { status: "failed", error });
}

async function forgetKeyStep(runId: string): Promise<void> {
  "use step";
  await deleteProviderKey(runId);
}
