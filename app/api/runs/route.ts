import { start } from "workflow/api";
import { z } from "zod";
import { repoApp } from "@/content/copy";
import { isOperator, readSession } from "@/lib/auth/session";
import { caseDefinitions } from "@/lib/cases";
import { providerNames } from "@/lib/format";
import { canUse } from "@/lib/github/user";
import { runCapUsd } from "@/lib/guard/spend";
import { seal } from "@/lib/guard/seal";
import { readBody, refuse } from "@/lib/http";
import { newId } from "@/lib/ids";
import { checkKey } from "@/lib/providers/check-key";
import { Provider } from "@/lib/schemas/status";
import { createRun, saveProviderKey, updateRun } from "@/lib/store/queries";
import { migrateWorkflow } from "@/workflows/migrate";
import { scheduleWorkflow } from "@/workflows/schedule";

const modelId = z.string().regex(/^[A-Za-z0-9][\w.:-]{1,120}$/);
const Body = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("migrate"),
    repo: z.string(),
    provider: Provider,
    from: modelId,
    to: modelId,
    capUsd: z.number().positive().max(50),
    maxIterations: z.number().int().min(1).max(8).default(4),
    key: z.string().min(8).max(400),
  }),
  z.object({ kind: z.literal("case"), slug: z.string() }),
  z.object({ kind: z.literal("schedule") }),
]);

export async function POST(request: Request) {
  const body = await readBody(request, Body);
  if (!body) return refuse(400, "bad_request", repoApp.states.badRequest);
  const id = newId();
  if (body.kind === "migrate") {
    const session = await readSession();
    if (!session || !(await canUse(session.token, body.repo))) return refuse(403, "not_installed", repoApp.states.notInstalled);
    const status = await checkKey(body.provider, body.key);
    if (status !== 200) return refuse(400, "key_refused", repoApp.states.keyRefused(providerNames[body.provider], status));
    await createRun({ id, kind: "migrate", subject: body.repo, owner: session.login });
    await saveProviderKey(id, body.provider, seal(body.key));
    const { provider, from, to, capUsd, maxIterations, repo } = body;
    const run = await start(migrateWorkflow, [
      { runId: id, repo, fork: null, pair: { provider, from, to }, maxIterations, capUsd, ownKey: true, asOwner: true },
    ]);
    await updateRun(id, { workflowId: run.runId });
    return Response.json({ id }, { status: 202 });
  }
  if (!(await isOperator(request))) return refuse(403, "operator_only", repoApp.states.badRequest);
  if (body.kind === "schedule") {
    await createRun({ id, kind: "schedule", subject: "schedules" });
    await start(scheduleWorkflow, [id]);
    return Response.json({ id }, { status: 202 });
  }
  const definition = caseDefinitions.find(({ slug }) => slug === body.slug);
  if (!definition) return refuse(404, "case_not_found", body.slug);
  await createRun({ id, kind: "migrate", subject: definition.upstream });
  await start(migrateWorkflow, [
    { runId: id, repo: definition.upstream, fork: definition.fork, pair: definition.pair, maxIterations: 4, capUsd: runCapUsd(), ownKey: false, asOwner: true },
  ]);
  return Response.json({ id }, { status: 202 });
}
