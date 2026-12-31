import { verifyFor } from "@/lib/auth/session";
import { refuse } from "@/lib/http";
import { checkpointStream } from "@/lib/pipeline/heir";

export const maxDuration = 300;

export async function GET(request: Request, { params }: RouteContext<"/api/heir/[slug]/checkpoint">) {
  const { slug } = await params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if ((await verifyFor("checkpoint", token)) !== slug) return refuse(401, "unauthorized", "A signed link is needed.");
  const stream = await checkpointStream(slug);
  return stream ? new Response(stream, { headers: { "content-type": "application/zstd" } }) : refuse(404, "not_found", slug);
}
