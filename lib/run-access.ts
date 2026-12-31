import { isOperator, readSession } from "./auth/session";
import type { RunDocument } from "./schemas/run";
import { readRun, runOwner } from "./store/queries";
import { savedRun } from "./store/saved";

export interface LoadedRun {
  document: RunDocument;
  replayed: boolean;
}

export async function loadRun(id: string, request?: Request): Promise<LoadedRun | null> {
  const document = await readRun(id).catch(() => null);
  if (!document) {
    const saved = await savedRun(id);
    return saved && { document: saved, replayed: true };
  }
  const owner = await runOwner(id);
  if (owner && owner !== (await readSession())?.login && !(request && (await isOperator(request)))) return null;
  return { document, replayed: false };
}
