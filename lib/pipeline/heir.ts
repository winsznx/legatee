import { codeStep } from "../agents/router";
import { signFor } from "../auth/session";
import { heir as copy, run as runCopy } from "../../content/copy";
import { duration } from "../format";
import { costOf } from "../guard/prices";
import { SpendCapError, type Budget } from "../guard/spend";
import { mapLimit } from "../concurrency";
import { trainerMinimum } from "../heir/expand";
import { compareRow, countParity, percentile } from "../heir/parity";
import { renderPrompt } from "../heir/render";
import { recordTestament } from "../heir/testament";
import { AdaptionTrainer } from "../heir/trainer/adaption";
import { buildTrainingFile, type Candidate } from "../heir/trainfile";
import { parseJsonl, toJsonl } from "../jsonl";
import { adapterStatus, askHeir, HeirUnreachableError, loadAdapter } from "../providers/heir";
import { chat } from "../providers/openai";
import { HeldOutRow, TestamentRow, TrainingRow, type HeirRecord, type ParityRow, type TrainerRun } from "../schemas/heir";
import { putPrivate, readPrivate, streamPrivate } from "../store/files";
import { changeHeir, readHeir } from "../store/queries";
import type { Trace } from "../trace/record";
import { judgeAll } from "../replay/judge";
import { z } from "zod";

export interface HeirRequest {
  runId: string;
  slug: string;
  systemPrompt: string;
  adapter: string;
  baseModel: string;
  maxIterations: number;
  augmentRows: number;
  capUsd: number;
  ownKey: boolean;
  attachTo: { runId: string; datasetId: string } | null;
}

export const heirFiles = (slug: string) => ({
  heldOut: `heirs/${slug}/heldout.jsonl`,
  candidates: `heirs/${slug}/candidates.jsonl`,
  testament: `heirs/${slug}/testament.jsonl`,
  training: `heirs/${slug}/train.jsonl`,
  checkpoint: `heirs/${slug}/checkpoint.tar.zst`,
});

const CandidateRow = z.object({ input: z.string(), answer: z.string(), origin: z.enum(["original", "distilled", "augmented"]) });

export class HeirStopped extends Error {}

export async function heirOf(slug: string): Promise<HeirRecord> {
  const found = await readHeir(slug);
  if (!found) throw new Error(`No heir case named ${slug}`);
  return found.heir;
}

const required = async (path: string) => {
  const text = await readPrivate(path);
  if (text === null) throw new Error(`Missing file ${path}`);
  return text;
};

export async function recordHeldOut(request: HeirRequest, key: string | undefined, trace: Trace, budget: Budget): Promise<number> {
  const { slug, systemPrompt } = request;
  const files = heirFiles(slug);
  const heir = await heirOf(slug);
  const started = Date.now();
  const heldOut = parseJsonl(await required(files.heldOut), HeldOutRow);
  const saved = [...heir.testament];
  const recorded = new Set(saved.map((row) => row.row));
  if (recorded.size < heldOut.length) {
    if (!key) throw new HeirStopped("No key was set for the old model, so its answers can't be recorded.");
    const end = await recordTestament({
      rows: heldOut,
      recorded,
      concurrency: 6,
      withinCap: () => budget.spent < budget.capUsd,
      save: (row) => saved.push(row),
      ask: async (input) => {
        budget.check(budget.replayPayer);
        const reply = await trace.tool(
          "provider.call",
          { model: heir.oldModel, input },
          () =>
            chat({
              model: heir.oldModel,
              key,
              messages: [...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []), { role: "user" as const, content: input }],
              params: { temperature: 0 },
            }),
          {
            preview: ({ text, error }) => error?.message ?? text,
            requestId: ({ requestId }) => requestId,
            costUsd: ({ usage }) => (usage ? costOf(heir.oldModel, usage) : null),
            payer: budget.replayPayer,
            failed: ({ error }) => error !== null,
          },
        );
        if (reply.usage) budget.add(costOf(heir.oldModel, reply.usage), budget.replayPayer);
        return reply;
      },
    });
    saved.sort((a, b) => a.row - b.row);
    await changeHeir(slug, { testament: saved });
    if (end.kind === "capped") {
      const { message } = new SpendCapError("run", budget.capUsd, budget.spent);
      trace.guardrail({ rule: "spend", subject: "testament", reason: message });
      throw new HeirStopped(message);
    }
    if (end.kind !== "done") throw new HeirStopped(end.kind === "refused" ? end.message : `The old model stopped answering: ${end.kind}.`);
  }
  for (const row of saved.slice(0, 5)) trace.record("TestamentRow", row);
  await trace.tool("blob.put", { path: files.testament, rows: saved.length }, () => putPrivate(files.testament, toJsonl(saved), "application/jsonl"));
  trace.route(codeStep("Testator", "Record the held-out rows", { message: copy.testament.recorded(saved.length, (saved.at(-1)?.recordedAt ?? "").slice(0, 10)), durationMs: Date.now() - started }));
  return saved.length;
}

export async function checkTrainingFile(request: HeirRequest, trace: Trace): Promise<{ kept: number }> {
  const { slug, augmentRows } = request;
  const files = heirFiles(slug);
  const [heir, candidates] = [await heirOf(slug), parseJsonl(await required(files.candidates), CandidateRow) satisfies Candidate[]];
  const heldOut = heir.testament.map((row) => row.input);
  const { rows, report } = buildTrainingFile(candidates, heldOut, (input) => renderPrompt(heir.heirPrefix, [{ role: "user", content: input }]));
  report.origins.augmented = augmentRows;
  await trace.tool("blob.put", { path: files.training, rows: rows.length }, () => putPrivate(files.training, toJsonl(rows), "application/jsonl"));
  await changeHeir(slug, { training: report });
  for (const row of rows.slice(0, 5)) trace.record("TrainingRow", row);
  if (report.dropped.leaked) {
    trace.guardrail({ rule: "unverified", subject: slug, reason: `Dropped ${report.dropped.leaked} training rows that were too close to a held-out row.` });
  }
  trace.route(codeStep("Tutor", "Check the training file", { message: `${report.kept} rows kept of ${report.read}.` }));
  if (report.kept + augmentRows < trainerMinimum) throw new HeirStopped(`The trainer needs ${trainerMinimum} rows. This file has ${report.kept}.`);
  return { kept: report.kept };
}

const trainer = () => {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) throw new HeirStopped("ADAPTION_API_KEY is not set, so nothing can be trained.");
  return new AdaptionTrainer(key);
};

export async function startTraining(request: HeirRequest, trace: Trace): Promise<string> {
  const { slug, runId, baseModel, maxIterations, augmentRows } = request;
  const rows = parseJsonl(await required(heirFiles(slug).training), TrainingRow);
  const datasetId = await trace.tool("adaption.upload", { name: `legatee-${slug}`, rows: rows.length }, () => trainer().upload(`legatee-${slug}-${runId}`, rows), {
    preview: (id) => id,
  });
  trace.route(codeStep("Tutor", "Upload the training file", { message: `${rows.length} rows as dataset ${datasetId}` }));
  await changeHeir(slug, { state: "training", timeline: [] });
  trace.record("HeirRun", { slug, datasetId, baseModel, maxIterations, augmentRows });
  return datasetId;
}

export async function launchTraining(request: HeirRequest, datasetId: string, trace: Trace): Promise<string | null> {
  const { slug, runId, baseModel, maxIterations, augmentRows } = request;
  if (!(await trainer().datasetReady(datasetId))) return null;
  const run = await trace.tool(
    "adaption.train",
    { datasetId, baseModel, maxIterations, augmentRows },
    () => trainer().launch({ name: slug, datasetId, baseModel, maxIterations, augmentRows, idempotencyKey: runId }),
    { preview: ({ runId: id, status }) => `${id} ${status}`, requestId: ({ runId: id }) => id },
  );
  await noteTraining(slug, run, trace);
  return run.runId;
}

export async function noteTraining(slug: string, run: TrainerRun, trace: Trace): Promise<void> {
  const { timeline } = await heirOf(slug);
  const last = timeline.at(-1);
  const moved = last?.status !== run.status || last.iterations !== run.iterations;
  if (moved) trace.record("HeirRun", run);
  await changeHeir(slug, {
    trainer: run,
    ...(moved && { timeline: [...timeline, { at: new Date().toISOString(), status: run.status, iterations: run.iterations }] }),
  });
}

export async function checkTraining(slug: string, trainerRunId: string, trace: Trace): Promise<TrainerRun> {
  const run = await trace.tool("adaption.status", { run: trainerRunId }, () => trainer().status(trainerRunId), {
    preview: ({ status, iterations }) => `${status}, ${iterations} iterations`,
  });
  await noteTraining(slug, run, trace);
  if (run.status === "succeeded") {
    const { createdAt, completedAt } = run;
    const ms = createdAt && completedAt ? Date.parse(completedAt) - Date.parse(createdAt) : null;
    trace.route(codeStep("Tutor", "Train the heir", { message: ms === null ? null : `${run.trainer}, ${duration(ms)}`, durationMs: ms }));
  }
  return run;
}

export async function fetchCheckpoint(slug: string, trainerRunId: string, trace: Trace): Promise<void> {
  const path = heirFiles(slug).checkpoint;
  await trace.tool("adaption.download", { run: trainerRunId, path }, async () => putPrivate(path, await trainer().download(trainerRunId), "application/zstd"), {
    preview: (saved) => saved,
  });
  await changeHeir(slug, { state: "loading" });
}

export async function sendToHost({ slug, adapter, baseModel }: HeirRequest, trace: Trace, siteUrl: string): Promise<void> {
  const token = await signFor("checkpoint", slug, 30);
  const job = await trace.tool("heir.load", { adapter, baseModel }, () => loadAdapter(adapter, `${siteUrl}/api/heir/${slug}/checkpoint?token=${token}`, baseModel), {
    preview: ({ status }) => status,
  });
  if (job.status === "failed") throw new HeirStopped(job.error ?? "The heir host couldn't load the adapter.");
}

export async function hostReady({ adapter, slug }: HeirRequest, trace: Trace): Promise<boolean> {
  const job = await adapterStatus(adapter);
  if (job.status === "failed") throw new HeirStopped(job.error ?? "The heir host couldn't convert the adapter.");
  if (job.status !== "loaded") return false;
  const { testament, heirPrefix } = await heirOf(slug);
  const [canary] = testament;
  if (!canary) throw new Error("The testament is empty");
  const reply = await trace
    .tool("heir.ask", { adapter, canary: canary.row }, () => askHeir(adapter, [{ role: "user", content: renderPrompt(heirPrefix, [{ role: "user", content: canary.input }]) }]), {
      preview: ({ text, error }) => error?.message ?? text,
      failed: ({ error }) => error !== null,
    })
    .catch((error: unknown) => {
      if (error instanceof HeirUnreachableError) return null;
      throw error;
    });
  if (!reply || reply.error) return false;
  trace.route(codeStep("Steward", "Load the adapter and ask one row", { message: reply.text, durationMs: reply.latencyMs }));
  await changeHeir(slug, { state: "comparing", adapter, parity: [], serving: null });
  return true;
}

export const comparisonChunk = 10;

export async function compareChunk({ slug, adapter }: HeirRequest, from: number, trace: Trace, budget: Budget): Promise<number> {
  const heir = await heirOf(slug);
  const compared = new Set(heir.parity.map(({ row }) => row));
  const rows = heir.testament.slice(from, from + comparisonChunk).filter(({ row }) => !compared.has(row));
  const asked = await mapLimit(rows, 2, async (row) => {
    const reply = await trace.tool(
      "heir.ask",
      { adapter, row: row.row },
      () => askHeir(adapter, [{ role: "user", content: renderPrompt(heir.heirPrefix, [{ role: "user", content: row.input }]) }]),
      { preview: ({ text, error }) => error?.message ?? text, failed: ({ error }) => error !== null },
    );
    return { row, reply, result: compareRow(row, reply) };
  });
  const settled = await settleMeaning(asked.filter(({ reply }) => !reply.error), trace, budget);
  for (const result of settled.filter(({ matched }) => !matched)) trace.record("ParityRow", result);
  await changeHeir(slug, { parity: [...heir.parity, ...settled].sort((a, b) => a.row - b.row) });
  const unreachable = asked.find(({ reply }) => reply.error);
  if (unreachable) throw new HeirUnreachableError(`The heir host failed on row ${unreachable.row.row}: ${unreachable.reply.error?.message}`);
  return from + comparisonChunk < heir.testament.length ? from + comparisonChunk : -1;
}

type Asked = { row: TestamentRow; reply: Awaited<ReturnType<typeof askHeir>>; result: ParityRow };

async function settleMeaning(asked: Asked[], trace: Trace, budget: Budget): Promise<ParityRow[]> {
  const free = asked.filter(({ result }) => result.failedCheck === "meaning");
  if (!free.length) return asked.map(({ result }) => result);
  const opinions = await judgeAll(
    "openai",
    free.map(({ row, reply }) => ({ replay: { id: String(row.row), messages: [{ role: "user" as const, content: row.input }] }, old: { text: row.answer, toolCalls: [] }, next: reply })),
    trace,
    budget,
  );
  return asked.map(({ row, result }) => {
    const given = opinions.get(String(row.row)) ?? [];
    const same = given.length === 2 && given.every((opinion) => opinion.meaning === "same");
    return result.failedCheck === "meaning" && same ? { ...result, matched: true, failedCheck: null } : result;
  });
}

export async function finishHeir(slug: string, trace: Trace): Promise<void> {
  const { parity } = await heirOf(slug);
  const counts = countParity(parity);
  const times = parity.map((row) => row.latencyMs);
  await changeHeir(slug, {
    state: "ready",
    error: null,
    serving: {
      measuredAt: new Date().toISOString(),
      rows: parity.length,
      p50Ms: percentile(times, 0.5),
      p95Ms: percentile(times, 0.95),
      threads: 2,
    },
  });
  trace.route(codeStep("Steward", "Compare on the held-out rows", { rule: runCopy.routing.code, message: copy.comparison.matched(counts.matched, counts.total) }));
}

export const checkpointStream = (slug: string) => streamPrivate(heirFiles(slug).checkpoint);
