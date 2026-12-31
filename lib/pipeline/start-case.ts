import { start } from "workflow/api";
import { migrateWorkflow } from "@/workflows/migrate";
import type { CaseDefinition } from "../cases";
import { runCapUsd } from "../guard/spend";
import { newId } from "../ids";
import { createRun } from "../store/queries";
import { startRun } from "./start-run";

export async function startCase({ upstream, fork, pair }: CaseDefinition, waitSeconds: number): Promise<string> {
  const runId = newId();
  await createRun({ id: runId, kind: "migrate", subject: upstream });
  await startRun(runId, () =>
    start(migrateWorkflow, [{ runId, repo: upstream, fork, pair, maxIterations: 4, capUsd: runCapUsd(), ownKey: false, asOwner: true, waitSeconds }]),
  );
  return runId;
}
