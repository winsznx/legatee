import { start } from "workflow/api";
import { scheduleWorkflow } from "@/workflows/schedule";
import { caseDefinitions, type CaseDefinition } from "../cases";
import { pullFor } from "../github/pulls";
import { startStandIn } from "../heir/start-stand-in";
import { standin } from "../heir/standin";
import { serverKeys } from "../replay/ask";
import type { Run, RunStatus } from "../schemas/run";
import { newId } from "../ids";
import { attempts, createRun, readHeir, updateRun } from "../store/queries";
import { startCase } from "./start-case";

const apartSeconds = 360;
const runsPerCase = 2;
const finished = new Set<RunStatus>(["succeeded", "failed", "stopped"]);

export async function daily(): Promise<void> {
  const id = newId();
  await createRun({ id, kind: "schedule", subject: "schedules" });
  await start(scheduleWorkflow, [id]);

  const heir = await readHeir(standin.slug);
  if (!heir || heir.heir.state === "failed") await startStandIn();

  let waiting = 0;
  for (const definition of caseDefinitions) {
    const runs = await attempts("migrate", definition.upstream);
    const [last] = runs;
    if (last && !finished.has(last.status)) continue;
    if (runs.filter((run) => ranSomething(run, definition)).length < runsPerCase) {
      await startCase(definition, waiting * apartSeconds);
      waiting += 1;
    } else if (last?.summary.kind === "migrate" && !last.summary.migration.pull) {
      const pull = await pullFor(definition.fork, last.id);
      if (pull) await updateRun(last.id, { summary: { kind: "migrate", migration: { ...last.summary.migration, pull } } });
    }
  }
}

function ranSomething({ status, summary }: Run, { pair }: CaseDefinition): boolean {
  if (status !== "succeeded" || summary.kind !== "migrate") return false;
  return !serverKeys()[pair.provider] || summary.migration.after.some((result) => result.verdict !== "not_run");
}
