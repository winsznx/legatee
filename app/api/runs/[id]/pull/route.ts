import { repoApp } from "@/content/copy";
import { isOperator, readSession } from "@/lib/auth/session";
import { openMigrationPullRequest } from "@/lib/github/migration-pr";
import { PullRequestError } from "@/lib/github/pr";
import { canUse } from "@/lib/github/user";
import { refuse } from "@/lib/http";
import { siteUrl } from "@/lib/site";
import { readRun, runOwner, updateRun } from "@/lib/store/queries";
import { Trace } from "@/lib/trace/record";

export const maxDuration = 120;

export async function POST(request: Request, { params }: RouteContext<"/api/runs/[id]/pull">) {
  const { id } = await params;
  const document = await readRun(id);
  if (document?.run.summary.kind !== "migrate" || document.run.status !== "succeeded") return refuse(404, "run_not_found", id);
  const { migration } = document.run.summary;
  const target = migration.fork ?? migration.repo;
  if (!(await isOperator(request))) {
    const session = await readSession();
    if (!session || session.login !== (await runOwner(id)) || !(await canUse(session.token, target))) {
      return refuse(403, "not_installed", repoApp.states.notInstalled);
    }
  }
  if (migration.pull) return Response.json(migration.pull);
  const trace = new Trace(id);
  try {
    const pull = await openMigrationPullRequest(migration, id, siteUrl(), trace);
    await updateRun(id, { summary: { kind: "migrate", migration: { ...migration, pull } } });
    return Response.json(pull, { status: 201 });
  } catch (error) {
    if (!(error instanceof PullRequestError)) throw error;
    if (error.reason === "already_open" && error.number) return refuse(409, error.reason, repoApp.states.alreadyOpen(error.number));
    return refuse(error.reason === "not_installed" ? 403 : 422, error.reason, error.reason === "not_installed" ? repoApp.states.notInstalled : error.message);
  } finally {
    await trace.flush();
  }
}
