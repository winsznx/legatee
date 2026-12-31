import { Webhooks } from "@octokit/webhooks";
import { refuse } from "@/lib/http";

export async function POST(request: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  const signature = request.headers.get("x-hub-signature-256");
  const body = await request.text();
  if (!secret || !signature || !(await new Webhooks({ secret }).verify(body, signature))) {
    return refuse(401, "bad_signature", "The signature doesn't match.");
  }
  return Response.json({ event: request.headers.get("x-github-event"), received: true }, { status: 202 });
}
