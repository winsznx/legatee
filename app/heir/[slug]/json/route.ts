import { loadHeir } from "@/lib/heir/load";
import { refuse } from "@/lib/http";

export async function GET(_request: Request, { params }: RouteContext<"/heir/[slug]/json">) {
  const { slug } = await params;
  const found = await loadHeir(slug);
  if (!found) return refuse(404, "heir_not_found", slug);
  return Response.json({ label: found.replayed ? "Replayed run" : null, heir: found.heir });
}
