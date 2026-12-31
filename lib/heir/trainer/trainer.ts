import type { TrainerRun, TrainingRow } from "../../schemas/heir";

export interface LaunchRequest {
  name: string;
  datasetId: string;
  baseModel: string;
  maxIterations: number;
  augmentRows: number;
  idempotencyKey: string;
}

export interface Trainer {
  upload(name: string, rows: readonly TrainingRow[]): Promise<string>;
  datasetReady(datasetId: string): Promise<boolean>;
  launch(request: LaunchRequest): Promise<TrainerRun>;
  status(runId: string): Promise<TrainerRun>;
  download(runId: string): Promise<ReadableStream<Uint8Array>>;
}

export class TrainerError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
