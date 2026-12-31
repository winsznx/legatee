import { sameHash } from "../guard/seal";
import type { HeirRecord } from "../schemas/heir";
import { readHeir } from "../store/queries";

export const bearerFrom = (request: Request) => request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";

export async function heirForKey(slug: string, key: string): Promise<HeirRecord | null> {
  if (!key) return null;
  const found = await readHeir(slug);
  return found?.keyHash && sameHash(key, found.keyHash) ? found.heir : null;
}
