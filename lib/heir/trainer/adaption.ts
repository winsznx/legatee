import { createHash } from "node:crypto";
import { z } from "zod";
import { toJsonl } from "../../jsonl";
import { TrainerRun, TrainerStatus, type TrainingRow } from "../../schemas/heir";
import { TrainerError, type LaunchRequest, type Trainer } from "./trainer";

const host = "https://api.prod.adaptionlabs.ai/api/v1";

const CreatedDataset = z.looseObject({
  dataset_id: z.string(),
  upload_instructions: z.looseObject({ url: z.url(), method: z.string() }),
});

const DatasetStatus = z.looseObject({
  status: z.enum(["pending", "running", "awaiting_input", "succeeded", "failed"]),
  row_count: z.number().nullish(),
  error_data: z.looseObject({ message: z.string() }).nullish(),
});

const Experiment = z.looseObject({
  id: z.string(),
  dataset_id: z.string().nullish(),
  model: z.string(),
  status: TrainerStatus,
  created_at: z.string().nullish(),
  completed_at: z.string().nullish(),
  iterations_completed: z.number().nullish(),
  best_win_rate: z.number().nullish(),
  download_available: z.boolean().nullish(),
  error: z.string().nullish(),
});

const Balance = z.looseObject({ available_credits: z.number() });

const BaseModels = z.looseObject({
  models: z.array(
    z.looseObject({ id: z.string(), model_size: z.string().nullish(), training_types: z.array(z.string()).nullish() }),
  ),
});

export class AdaptionTrainer implements Trainer {
  constructor(private readonly key: string) {}

  private async call<T>(schema: z.ZodType<T>, path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${host}${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${this.key}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new TrainerError(response.status, (await response.text()).slice(0, 1000));
    return schema.parse(await response.json());
  }

  async upload(name: string, rows: readonly TrainingRow[]): Promise<string> {
    const file = Buffer.from(toJsonl(rows.map(({ prompt, completion }) => ({ prompt, completion }))));
    const { dataset_id, upload_instructions } = await this.call(CreatedDataset, "/datasets", {
      source: {
        name,
        file_format: "jsonl",
        processing_mode: "raw",
        column_mapping: { prompt: "prompt", completion: "completion" },
      },
    });
    const put = await fetch(upload_instructions.url, {
      method: upload_instructions.method,
      body: file,
      signal: AbortSignal.timeout(60_000),
    });
    if (!put.ok) throw new TrainerError(put.status, (await put.text()).slice(0, 1000));
    await this.call(z.looseObject({}), `/datasets/${dataset_id}/upload/complete`, {
      file_size_bytes: file.byteLength,
      sha256: createHash("sha256").update(file).digest("hex"),
    });
    return dataset_id;
  }

  async datasetReady(datasetId: string): Promise<boolean> {
    const dataset = await this.call(DatasetStatus, `/datasets/${datasetId}/status`);
    if (dataset.status === "failed") throw new TrainerError(422, dataset.error_data?.message ?? dataset.status);
    return dataset.status === "succeeded";
  }

  async launch({ datasetId, baseModel, maxIterations, augmentRows, idempotencyKey }: LaunchRequest): Promise<TrainerRun> {
    const experiment = await this.call(Experiment, "/autoscientist", {
      dataset_id: datasetId,
      model: baseModel,
      max_iterations: maxIterations,
      training_method: "instruction",
      idempotency_key: idempotencyKey,
      ...(augmentRows > 0 && { augmentation_domain_rows: augmentRows }),
    });
    return toRun(experiment);
  }

  async status(runId: string): Promise<TrainerRun> {
    return toRun(await this.call(Experiment, `/autoscientist/${runId}`));
  }

  async download(runId: string): Promise<ReadableStream<Uint8Array>> {
    const response = await fetch(`${host}/autoscientist/${runId}/download`, {
      headers: { authorization: `Bearer ${this.key}` },
    });
    if (!response.ok || !response.body) throw new TrainerError(response.status, (await response.text()).slice(0, 1000));
    return response.body;
  }

  async credits(): Promise<number> {
    const quote = await this.call(Balance, "/datasets/invent", {
      dataset_prompt: "Short bank support questions",
      rows: 100,
      estimate: true,
    });
    return quote.available_credits;
  }

  async baseModels() {
    return (await this.call(BaseModels, "/autoscientist/models")).models;
  }
}

function toRun(experiment: z.infer<typeof Experiment>): TrainerRun {
  return {
    trainer: "Adaption AutoScientist",
    runId: experiment.id,
    datasetId: experiment.dataset_id ?? null,
    baseModel: experiment.model,
    status: experiment.status,
    iterations: experiment.iterations_completed ?? 0,
    winRate: experiment.best_win_rate ?? null,
    downloadable: experiment.download_available ?? false,
    createdAt: experiment.created_at ?? null,
    completedAt: experiment.completed_at ?? null,
    error: experiment.error ?? null,
  };
}
