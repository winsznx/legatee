import { readSession } from "./auth/session";
import type { RunDocument } from "./schemas/run";
import { readRun, runOwner } from "./store/queries";
import { savedRun } from "./store/saved";

export interface LoadedRun {
  document: RunDocument;
  replayed: boolean;
}

export async function loadRun(id: string): Promise<LoadedRun | null> {
  const document = await readRun(id).catch(() => null);
  const owner = document && (await runOwner(id));
  if (document && (!owner || owner === (await readSession())?.login)) return { document, replayed: false };
  const saved = await savedRun(id);
  return saved && { document: saved, replayed: true };
}
