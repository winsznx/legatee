import type { ProviderReply, RejectedParam, ReplayCase } from "../schemas/replay";

type Params = ReplayCase["params"];

const unsupported = /unsupported|not support|deprecated|not allowed|\bomit\b/i;
const useInstead = /use ['"`](\w+)['"`] instead/i;

export function rejectedBy(reply: ProviderReply, sent: Params): string | null {
  const param = reply.error?.param?.split(".")[0];
  return reply.status === 400 && param && param in sent && unsupported.test(reply.error?.message ?? "") ? param : null;
}

export const replacementIn = (message: string) => useInstead.exec(message)?.[1] ?? null;

export function withoutRejected(model: string, params: Params, rejected: ReadonlyMap<string, RejectedParam>): Params {
  return Object.fromEntries(
    Object.entries(params).flatMap(([name, value]) => {
      const rule = rejected.get(`${model}:${name}`);
      if (!rule) return [[name, value]];
      const replacement = replacementIn(rule.message);
      return replacement ? [[replacement, value]] : [];
    }),
  );
}
