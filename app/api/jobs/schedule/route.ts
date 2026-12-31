import { handleSchedule } from "@vercel/schedules";
import { start } from "workflow/api";
import { newId } from "@/lib/ids";
import { createRun } from "@/lib/store/queries";
import { scheduleWorkflow } from "@/workflows/schedule";

export const POST = handleSchedule(async () => {
  const id = newId();
  await createRun({ id, kind: "schedule", subject: "schedules" });
  await start(scheduleWorkflow, [id]);
});
