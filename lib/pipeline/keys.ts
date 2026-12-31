import { unseal } from "../guard/seal";
import { serverKeys, type ProviderKeys } from "../replay/ask";
import { readProviderKey } from "../store/queries";

export async function keysFor(runId: string, ownKey: boolean): Promise<ProviderKeys> {
  if (!ownKey) return serverKeys();
  const saved = await readProviderKey(runId);
  return saved ? { [saved.provider]: unseal(saved.sealed) } : {};
}
