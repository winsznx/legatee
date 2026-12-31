import { z } from "zod";
import { repoApp } from "@/content/copy";
import { isOperator, readSession } from "@/lib/auth/session";
import { openHeirPullRequest } from "@/lib/github/heir-pr";
import { PullRequestError } from "@/lib/github/pr";
import { canUse } from "@/lib/github/user";
import { readBody, refuse } from "@/lib/http";
import { siteUrl } from "@/lib/site";
import { changeHeir, readHeir } from "@/lib/store/queries";
import { Trace } from "@/lib/trace/record";

export const maxDuration = 120;

const Body = z.object({ repo: z.string(), language: z.enum(["python", "typescript"]) });

export async function POST(request: Request, { params }: RouteContext<"/api/heir/[slug]/pull">) {
  const { slug } = await params;
  const [body, found] = [await readBody(request, Body), await readHeir(slug)];
  if (!body) return refuse(400, "bad_request", repoApp.states.badRequest);
  if (!found?.heir.runId || found.heir.state !== "ready") return refuse(404, "heir_not_found", slug);
  if (!(await isOperator(request))) {
    const session = await readSession();
    if (!session || session.login !== found.owner || !(await canUse(session.token, body.repo))) return refuse(403, "not_installed", repoApp.states.notInstalled);
  }
  if (found.heir.pull) return Response.json(found.heir.pull);
  const trace = new Trace(found.heir.runId);
  try {
    const { url, number, repo, files } = await openHeirPullRequest(found.heir, body.repo, body.language, siteUrl(), trace);
    await changeHeir(slug, { pull: { url, number, repo, files } });
    return Response.json({ url, number }, { status: 201 });
  } catch (error) {
    if (!(error instanceof PullRequestError)) throw error;
    if (error.reason === "already_open" && error.number) return refuse(409, error.reason, repoApp.states.alreadyOpen(error.number));
    return refuse(error.reason === "not_installed" ? 403 : 422, error.reason, error.message);
  } finally {
    await trace.flush();
  }
}
