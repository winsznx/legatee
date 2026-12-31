import { readSession } from "../auth/session";
import type { HeirRecord } from "../schemas/heir";
import { publicHeirs, readHeir } from "../store/queries";
import { savedHeir, savedHeirs } from "../store/saved";

export interface LoadedHeir {
  heir: HeirRecord;
  replayed: boolean;
}

export async function loadHeir(slug: string): Promise<LoadedHeir | null> {
  const found = await readHeir(slug).catch(() => null);
  if (found) return found.owner && found.owner !== (await readSession())?.login ? null : { heir: found.heir, replayed: false };
  const saved = await savedHeir(slug);
  return saved && { heir: saved, replayed: true };
}

export async function loadHeirs(): Promise<LoadedHeir[]> {
  const live = await publicHeirs().catch(() => []);
  return live.length ? live.map((heir) => ({ heir, replayed: false })) : (await savedHeirs()).map((heir) => ({ heir, replayed: true }));
}
