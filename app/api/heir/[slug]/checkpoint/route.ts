import { readSession, verifyFor } from "@/lib/auth/session";
import { refuse } from "@/lib/http";
import { checkpointStream } from "@/lib/pipeline/heir";
import { heirOwner } from "@/lib/store/queries";

export const maxDuration = 300;

async function isMine(slug: string): Promise<boolean> {
  const [owner, session] = await Promise.all([heirOwner(slug), readSession()]);
  return owner !== null && owner === session?.login;
}

export async function GET(request: Request, { params }: RouteContext<"/api/heir/[slug]/checkpoint">) {
  const { slug } = await params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if ((await verifyFor("checkpoint", token)) !== slug && !(await isMine(slug))) return refuse(401, "unauthorized", "A signed link is needed.");
  const stream = await checkpointStream(slug);
  return stream ? new Response(stream, { headers: { "content-type": "application/zstd", "content-disposition": `attachment; filename="${slug}.tar.zst"` } }) : refuse(404, "not_found", slug);
}
