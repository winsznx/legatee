import { z } from "zod";
import { repoApp } from "@/content/copy";
import { readSession } from "@/lib/auth/session";
import { canUse } from "@/lib/github/user";
import { ChatFileError, parseChatFile, sharedSystem, splitHeldOut } from "@/lib/heir/chatfile";
import { planExpansion, trainerMinimum } from "@/lib/heir/expand";
import { startHeir } from "@/lib/heir/start";
import { buildTrainingFile, type Candidate } from "@/lib/heir/trainfile";
import { standin } from "@/lib/heir/standin";
import { takeTurn } from "@/lib/guard/limits";
import { estimateUsd } from "@/lib/guard/prices";
import type { HeirEstimate } from "@/lib/schemas/heir";
import { readBody, refuse } from "@/lib/http";
import { newId } from "@/lib/ids";
import { checkKey } from "@/lib/providers/check-key";
import { FileRefusedError, readOpenAiFile } from "@/lib/providers/openai-files";
import { latestSnapshots } from "@/lib/store/queries";

export const maxDuration = 300;

const Body = z.object({
  repo: z.string(),
  model: z.string().regex(/^ft:[\w.:-]{5,200}$/),
  training: z.string().max(4_000_000).default(""),
  trainingFileId: z.string().regex(/^file-[\w-]+$/).optional(),
  heldOut: z.string().max(4_000_000).default(""),
  baseModel: z.literal(standin.baseModel),
  letTrainerAdd: z.boolean().default(false),
  capUsd: z.number().positive().max(50),
  confirmed: z.boolean().default(false),
  key: z.string().min(8).max(400),
});

export async function POST(request: Request) {
  const body = await readBody(request, Body);
  if (!body) return refuse(400, "bad_request", repoApp.states.badRequest);
  const session = await readSession();
  if (!session || !(await canUse(session.token, body.repo))) return refuse(403, "not_installed", repoApp.states.notInstalled);
  const turn = await takeTurn(body.confirmed ? "train" : "estimate", session.login);
  if (!turn.allowed) return refuse(429, "visitor_limit", repoApp.states.tooMany(turn.limit, turn.scope));
  const status = await checkKey("openai", body.key);
  if (status !== 200) return refuse(400, "key_refused", repoApp.states.keyRefused("OpenAI", status));
  const base = body.model.split(":")[1] ?? "";
  const [snapshot] = await latestSnapshots("openai", 1);
  const shutdown = snapshot?.entries.find((entry) => entry.modelId === base)?.shutdownDate;
  if (!shutdown) return refuse(422, "unknown_model", repoApp.states.notFineTune(base));

  try {
    const text = body.trainingFileId ? await readOpenAiFile(body.trainingFileId, body.key) : body.training;
    if (!text.trim()) return refuse(400, "no_file", repoApp.states.needsFile);
    const rows = parseChatFile(text);
    const system = sharedSystem(rows);
    const supplied = body.heldOut.trim() ? parseChatFile(body.heldOut) : null;
    const { heldOut, training } = supplied ? { heldOut: supplied, training: rows } : splitHeldOut(rows, body.model);
    const prefix = system && `${system}\n\n`;
    const candidates: Candidate[] = training.map(({ input, answer }) => ({ input, answer, origin: "original" }));
    const { report } = buildTrainingFile(candidates, heldOut.map((row) => row.input), (input) => input);
    const { augment, missing } = planExpansion(report, body.letTrainerAdd);
    if (missing && !augment) return refuse(422, "too_few_rows", repoApp.states.tooFewRows(trainerMinimum, report.kept));
    if (!body.confirmed) {
      const estimate: HeirEstimate = {
        read: report.read,
        kept: report.kept,
        heldOut: heldOut.length,
        added: augment,
        recordingUsd: estimateUsd(body.model, heldOut.map((row) => prefix + row.input), heldOut.map((row) => row.answer)),
      };
      return Response.json(estimate);
    }
    const runId = newId();
    const started = await startHeir({
      record: {
        slug: `heir-${runId}`,
        name: body.repo,
        standIn: false,
        oldModel: body.model,
        shutdown,
        heirPrefix: prefix,
        samples: heldOut.slice(0, 3).map((row) => row.input),
      },
      request: { runId, systemPrompt: system, baseModel: body.baseModel, maxIterations: 1, augmentRows: augment, capUsd: body.capUsd, attachTo: null },
      heldOut: heldOut.map(({ input }) => ({ input })),
      candidates,
      owner: session.login,
      providerKey: body.key,
    });
    return Response.json({ ...started, slug: `heir-${runId}` }, { status: 202 });
  } catch (error) {
    if (error instanceof ChatFileError) return refuse(422, "invalid_line", repoApp.states.invalidLine(error.line, error.reason));
    if (error instanceof FileRefusedError) return refuse(400, "file_refused", repoApp.states.fileRefused(error.id, error.status));
    throw error;
  }
}
