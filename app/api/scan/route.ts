import { after } from "next/server";
import { z } from "zod";
import { scan as copy } from "@/content/copy";
import { readSession } from "@/lib/auth/session";
import { takeTurn, visitorId } from "@/lib/guard/limits";
import { canUse } from "@/lib/github/user";
import { readBody, refuse, refuseWithoutStore } from "@/lib/http";
import { newId } from "@/lib/ids";
import { scanRepo } from "@/lib/pipeline/scan";
import { parseRepoUrl } from "@/lib/repo-url";
import { addEvents, createRun, runningScans } from "@/lib/store/queries";
import { Trace } from "@/lib/trace/record";

export const maxDuration = 300;

const Body = z.object({ url: z.string().max(300), connected: z.boolean().default(false) });

export async function POST(request: Request) {
  const missing = refuseWithoutStore();
  if (missing) return missing;
  const body = await readBody(request, Body);
  const repo = body && parseRepoUrl(body.url);
  if (!repo) return refuse(400, "bad_url", copy.errors.badUrl);
  const session = body.connected ? await readSession() : null;
  if (body.connected && !(session && (await canUse(session.token, repo)))) return refuse(403, "private", copy.errors.private);
  const turn = await takeTurn("scan", visitorId(request));
  if (!turn.allowed) {
    const message = copy.errors.visitorLimit(turn.limit);
    await addEvents("visitors", [{ kind: "guardrail", at: new Date().toISOString(), data: { rule: "visitors", subject: "scan", reason: message } }]);
    return refuse(429, "visitor_limit", message);
  }
  const running = await runningScans();
  const id = newId();
  await createRun({ id, kind: "scan", subject: repo, owner: session?.login });
  after(() => scanRepo(id, repo, session !== null, new Trace(id)));
  return Response.json({ id, repo, running }, { status: 202 });
}
