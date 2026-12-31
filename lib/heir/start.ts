import { start } from "workflow/api";
import { heirWorkflow } from "@/workflows/heir";
import { hashKey, seal } from "../guard/seal";
import { newKey } from "../ids";
import { toJsonl } from "../jsonl";
import { heirFiles, type HeirRequest } from "../pipeline/heir";
import type { HeirRecord, HeldOutRow } from "../schemas/heir";
import { putPrivate } from "../store/files";
import { createRun, saveHeir, saveProviderKey, updateRun } from "../store/queries";
import { createHash } from "node:crypto";
import type { Candidate } from "./trainfile";

export const fineTuningClosed = "2026-12-15";

export interface HeirStart {
  record: Pick<HeirRecord, "slug" | "name" | "standIn" | "oldModel" | "shutdown" | "heirPrefix" | "samples">;
  request: Omit<HeirRequest, "slug" | "adapter" | "ownKey">;
  heldOut: readonly HeldOutRow[];
  candidates: readonly Candidate[];
  testament?: HeirRecord["testament"];
  owner?: string;
  providerKey?: string;
}

export async function startHeir({ record, request, heldOut, candidates, testament = [], owner, providerKey }: HeirStart): Promise<{ runId: string; key: string }> {
  const { slug } = record;
  const files = heirFiles(slug);
  const heldOutText = toJsonl(heldOut);
  const key = newKey();
  await Promise.all([
    putPrivate(files.heldOut, heldOutText, "application/jsonl"),
    putPrivate(files.candidates, toJsonl(candidates), "application/jsonl"),
  ]);
  await createRun({ id: request.runId, kind: "heir", subject: slug, owner });
  if (providerKey) await saveProviderKey(request.runId, "openai", seal(providerKey));
  await saveHeir(
    {
      ...record,
      fineTuningClosed,
      runId: request.runId,
      state: "recording",
      error: null,
      heldOutSha256: createHash("sha256").update(heldOutText).digest("hex"),
      testament,
      training: null,
      trainer: null,
      timeline: [],
      credits: null,
      parity: [],
      serving: null,
      adapter: null,
      pull: null,
    },
    owner,
    hashKey(key),
  );
  const run = await start(heirWorkflow, [{ ...request, slug, adapter: `${slug}-${request.runId}`, ownKey: Boolean(providerKey) }]);
  await updateRun(request.runId, { workflowId: run.runId });
  return { runId: request.runId, key };
}
