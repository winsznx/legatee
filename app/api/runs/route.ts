import { start } from "workflow/api";
import { z } from "zod";
import { repoApp } from "@/content/copy";
import { readSession } from "@/lib/auth/session";
import { providerNames } from "@/lib/format";
import { takeTurn } from "@/lib/guard/limits";
import { startRun } from "@/lib/pipeline/start-run";
import { canUse } from "@/lib/github/user";
import { seal } from "@/lib/guard/seal";
import { readBody, refuse } from "@/lib/http";
import { newId } from "@/lib/ids";
import { checkKey } from "@/lib/providers/check-key";
import { Provider } from "@/lib/schemas/status";
import { createRun, saveProviderKey } from "@/lib/store/queries";
import { migrateWorkflow } from "@/workflows/migrate";

const modelId = z.string().regex(/^[A-Za-z0-9][\w.:-]{1,120}$/);
const Body = z.object({
  repo: z.string(),
  provider: Provider,
  from: modelId,
  to: modelId,
  capUsd: z.number().positive().max(50),
  maxIterations: z.number().int().min(1).max(8).default(4),
  key: z.string().min(8).max(400),
});

export async function POST(request: Request) {
  const body = await readBody(request, Body);
  if (!body) return refuse(400, "bad_request", repoApp.states.badRequest);
  const id = newId();
  const session = await readSession();
  if (!session || !(await canUse(session.token, body.repo))) return refuse(403, "not_installed", repoApp.states.notInstalled);
  const turn = await takeTurn("migrate", session.login);
  if (!turn.allowed) return refuse(429, "visitor_limit", repoApp.states.tooMany(turn.limit, turn.scope));
  const status = await checkKey(body.provider, body.key);
  if (status !== 200) return refuse(400, "key_refused", repoApp.states.keyRefused(providerNames[body.provider], status));
  await createRun({ id, kind: "migrate", subject: body.repo, owner: session.login });
  await saveProviderKey(id, body.provider, seal(body.key));
  const { provider, from, to, capUsd, maxIterations, repo } = body;
  await startRun(id, () =>
    start(migrateWorkflow, [
      { runId: id, repo, fork: null, pair: { provider, from, to }, maxIterations, capUsd, ownKey: true, asOwner: true, waitSeconds: 0 },
    ]),
  );
  return Response.json({ id }, { status: 202 });
}
