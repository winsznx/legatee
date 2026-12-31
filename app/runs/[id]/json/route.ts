import { refuse } from "@/lib/http";
import { loadRun } from "@/lib/run-access";
import { runSections } from "@/lib/trace/sections";

export async function GET(_request: Request, { params }: RouteContext<"/runs/[id]/json">) {
  const { id } = await params;
  const run = await loadRun(id);
  if (!run) return refuse(404, "run_not_found", id);
  return Response.json({ run: run.document.run, label: run.replayed ? "Replayed run" : null, ...runSections(run.document) });
}
