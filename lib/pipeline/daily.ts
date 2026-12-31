import { start } from "workflow/api";
import { scheduleWorkflow } from "@/workflows/schedule";
import { caseDefinitions } from "../cases";
import { pullFor } from "../github/pulls";
import { startStandIn } from "../heir/start-stand-in";
import { standin } from "../heir/standin";
import { newId } from "../ids";
import { createRun, latestAttempt, readHeir, updateRun } from "../store/queries";
import { startCase } from "./start-case";

const apartSeconds = 360;

export async function daily(): Promise<void> {
  const id = newId();
  await createRun({ id, kind: "schedule", subject: "schedules" });
  await start(scheduleWorkflow, [id]);

  const heir = await readHeir(standin.slug);
  if (!heir || heir.heir.state === "failed") await startStandIn();

  for (const [index, definition] of caseDefinitions.entries()) {
    const last = await latestAttempt("migrate", definition.upstream);
    if (!last || last.status === "failed") await startCase(definition, index * apartSeconds);
    else if (last.summary.kind === "migrate" && !last.summary.migration.pull) {
      const pull = await pullFor(definition.fork, last.id);
      if (pull) await updateRun(last.id, { summary: { kind: "migrate", migration: { ...last.summary.migration, pull } } });
    }
  }
}
