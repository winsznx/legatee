import { getRun, start } from "workflow/api";
import { scheduleWorkflow } from "@/workflows/schedule";
import { caseDefinitions, pipelineChangedAt, type CaseDefinition } from "../cases";
import { pullFor } from "../github/pulls";
import { startStandIn } from "../heir/start-stand-in";
import { standin } from "../heir/standin";
import { serverKeys } from "../replay/ask";
import type { Run, RunStatus } from "../schemas/run";
import { newId } from "../ids";
import { attempts, createRun, deleteProviderKeysBefore, readHeir, updateRun, workflowOf } from "../store/queries";
import { startCase } from "./start-case";

const apartSeconds = 360;
const finished = new Set<RunStatus>(["succeeded", "failed", "stopped"]);

const longestRunMs = 24 * 60 * 60_000;

export async function daily(): Promise<void> {
  await deleteProviderKeysBefore(new Date(Date.now() - longestRunMs));
  const id = newId();
  await createRun({ id, kind: "schedule", subject: "schedules" });
  await start(scheduleWorkflow, [id]);

  const heir = await readHeir(standin.slug);
  if (!heir || heir.heir.state === "failed" || (heir.heir.state !== "ready" && (await hasEnded(heir.heir.runId)))) await startStandIn();

  let waiting = 0;
  for (const definition of caseDefinitions) {
    const [last] = await attempts("migrate", definition.upstream);
    if (last && !finished.has(last.status)) continue;
    if (!last || !isSettled(last, definition)) {
      await startCase(definition, waiting * apartSeconds);
      waiting += 1;
    } else if (last?.summary.kind === "migrate" && !last.summary.migration.pull) {
      const pull = await pullFor(definition.fork, last.id);
      if (pull) await updateRun(last.id, { summary: { kind: "migrate", migration: { ...last.summary.migration, pull } } });
    }
  }
}

async function hasEnded(runId: string | null): Promise<boolean> {
  const workflowId = runId && (await workflowOf(runId));
  if (!runId || !workflowId || !["cancelled", "failed"].includes(await getRun(workflowId).status)) return false;
  await updateRun(runId, { status: "stopped" });
  return true;
}

function isSettled({ status, startedAt, summary }: Run, { pair }: CaseDefinition): boolean {
  if (startedAt < pipelineChangedAt) return false;
  if (status !== "succeeded" || summary.kind !== "migrate") return false;
  const { after, reusedCases, baseline, baselineRun } = summary.migration;
  if (!reusedCases) return false;
  if (!serverKeys()[pair.provider]) return true;
  const ran = after.filter(({ verdict, next }) => verdict !== "not_run" && (next?.status ?? 0) < 500).length;
  return ran * 2 > after.length && (baselineRun !== null || baseline === "none");
}
