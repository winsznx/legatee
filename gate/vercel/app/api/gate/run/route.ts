import { getRun, start } from "workflow/api";
import { resumeGate, scanGate } from "@/workflows/gate";

export async function POST(request: Request) {
  const repo = new URL(request.url).searchParams.get("repo");
  if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) return Response.json({ error: "bad repo" }, { status: 400 });
  const run = repo ? await start(scanGate, [repo]) : await start(resumeGate, []);
  return Response.json({ runId: run.runId });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "missing id" }, { status: 400 });
  const run = getRun(id);
  const status = await run.status;
  return Response.json({
    status,
    askedOf: process.env.VERCEL_DEPLOYMENT_ID ?? null,
    result: status === "completed" ? await run.returnValue : null,
  });
}
