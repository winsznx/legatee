import { refuse } from "@/lib/http";
import { loadRun } from "@/lib/run-access";

export async function GET(request: Request, { params }: RouteContext<"/api/runs/[id]">) {
  const { id } = await params;
  const run = await loadRun(id, request);
  return run ? Response.json(run, { headers: { "cache-control": "no-store" } }) : refuse(404, "run_not_found", id);
}
