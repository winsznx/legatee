import { start } from "workflow/api";
import { migrateWorkflow } from "@/workflows/migrate";
import type { CaseDefinition } from "../cases";
import { runCapUsd } from "../guard/spend";
import { newId } from "../ids";
import { createRun, updateRun } from "../store/queries";

export async function startCase({ upstream, fork, pair }: CaseDefinition, waitSeconds: number): Promise<string> {
  const runId = newId();
  await createRun({ id: runId, kind: "migrate", subject: upstream });
  const run = await start(migrateWorkflow, [
    { runId, repo: upstream, fork, pair, maxIterations: 4, capUsd: runCapUsd(), ownKey: false, asOwner: true, waitSeconds },
  ]);
  await updateRun(runId, { workflowId: run.runId });
  return runId;
}
