import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { HeirRecord } from "../schemas/heir";
import { RunDocument } from "../schemas/run";
import { ScheduleSnapshot } from "../schemas/schedule";
import { Provider } from "../schemas/status";

const folder = join(process.cwd(), "data", "saved");

async function readSaved<T>(schema: z.ZodType<T>, ...path: string[]): Promise<T | null> {
  try {
    return schema.parse(JSON.parse(await readFile(join(folder, ...path), "utf8")));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

const safeName = (name: string) => /^[a-z0-9-]+$/i.test(name);

export const savedRun = async (id: string) => (safeName(id) ? readSaved(RunDocument, "runs", `${id}.json`) : null);
export const savedHeir = async (slug: string) =>
  safeName(slug) ? readSaved(HeirRecord, "heirs", `${slug}.json`) : null;

export async function savedRuns(): Promise<RunDocument[]> {
  const files = await readdir(join(folder, "runs")).catch(() => []);
  const documents = await Promise.all(files.filter((file) => file.endsWith(".json")).map((file) => savedRun(file.slice(0, -5))));
  return documents
    .filter((document) => document !== null)
    .sort((a, b) => b.run.startedAt.localeCompare(a.run.startedAt));
}

export async function savedHeirs(): Promise<HeirRecord[]> {
  const files = await readdir(join(folder, "heirs")).catch(() => []);
  const records = await Promise.all(files.filter((file) => file.endsWith(".json")).map((file) => savedHeir(file.slice(0, -5))));
  return records.filter((record) => record !== null);
}

export async function savedSnapshots(): Promise<ScheduleSnapshot[]> {
  const found = await Promise.all(Provider.options.map((provider) => readSaved(ScheduleSnapshot, "schedules", `${provider}.json`)));
  return found.filter((snapshot) => snapshot !== null);
}
