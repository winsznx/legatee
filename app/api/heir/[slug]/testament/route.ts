import { loadHeir } from "@/lib/heir/load";
import { refuse } from "@/lib/http";
import { toJsonl } from "@/lib/jsonl";

export async function GET(_request: Request, { params }: RouteContext<"/api/heir/[slug]/testament">) {
  const { slug } = await params;
  const found = await loadHeir(slug);
  if (!found) return refuse(404, "heir_not_found", slug);
  return new Response(toJsonl(found.heir.testament), {
    headers: { "content-type": "application/jsonl", "content-disposition": `attachment; filename="${slug}-testament.jsonl"` },
  });
}
