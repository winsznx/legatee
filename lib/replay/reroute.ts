import type { ProviderReply } from "../schemas/replay";
import type { SeenReroute } from "../schemas/scan";

const datedSuffix = /-(?:\d{4}-\d{2}-\d{2}|\d{8}|\d{3})$/;
const family = (modelId: string) => modelId.replace(/^models\//, "").replace(datedSuffix, "");

export function rerouteSeen(reply: ProviderReply): SeenReroute | null {
  if (!reply.answeredBy || family(reply.answeredBy) === family(reply.requested)) return null;
  return { asked: reply.requested, answeredBy: reply.answeredBy, at: reply.at, requestId: reply.requestId };
}
