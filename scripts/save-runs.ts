import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { HeirRecord } from "../lib/schemas/heir";
import { RunDocument } from "../lib/schemas/run";
import { ScheduleSnapshot } from "../lib/schemas/schedule";

const [site = "", ...runIds] = process.argv.slice(2);
const folder = join(import.meta.dirname, "..", "data", "saved");

async function fetchAs<T>(schema: z.ZodType<T>, path: string): Promise<T> {
  const response = await fetch(new URL(path, site));
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return schema.parse(await response.json());
}

async function save(kind: string, name: string, value: unknown): Promise<void> {
  await mkdir(join(folder, kind), { recursive: true });
  await writeFile(join(folder, kind, `${name}.json`), `${JSON.stringify(value)}\n`);
  process.stdout.write(`${kind}/${name}.json\n`);
}

const { snapshots } = await fetchAs(z.object({ snapshots: z.array(ScheduleSnapshot) }), "/schedule.json");
await Promise.all([
  ...snapshots.map((snapshot) => save("schedules", snapshot.provider, snapshot)),
  ...runIds.map(async (id) => {
    const { document } = await fetchAs(z.object({ document: RunDocument }), `/api/runs/${id}`);
    await save("runs", id, document);
    if (document.run.summary.kind !== "heir") return;
    const { heir } = await fetchAs(z.object({ heir: HeirRecord }), `/heir/${document.run.summary.slug}.json`);
    await save("heirs", heir.slug, heir);
  }),
]);
