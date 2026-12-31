import type { Provider } from "../schemas/status";
import type { RejectedParam, ReplayCase } from "../schemas/replay";
import { learnRejectedParam, rejectedParamsFor } from "../store/queries";
import { costOf } from "../guard/prices";
import type { Trace } from "../trace/record";
import { askModel } from "./ask";
import { rejectedBy } from "./rejected";

const probes: Record<string, unknown> = {
  temperature: 0.2,
  top_p: 0.9,
  max_tokens: 64,
  stop: ["\n\n"],
  presence_penalty: 0.5,
  frequency_penalty: 0.5,
  logit_bias: { "50256": -100 },
  logprobs: true,
  seed: 7,
};

const question: Pick<ReplayCase, "api" | "messages" | "tools" | "responseFormat"> = {
  api: "chat",
  messages: [{ role: "user", content: "Reply with the word ready." }],
  tools: [],
  responseFormat: null,
};

export async function probeParameters(provider: Provider, model: string, key: string, trace: Trace): Promise<RejectedParam[]> {
  const known = new Set((await rejectedParamsFor([model])).map((rule) => rule.param));
  const learned: RejectedParam[] = [];
  for (const [param, value] of Object.entries(probes).filter(([name]) => !known.has(name))) {
    const reply = await trace.tool(
      "provider.call",
      { model, probe: param, value },
      () => askModel(provider, model, { ...question, params: { [param]: value } }, key),
      { preview: ({ text, error }) => error?.message ?? text, requestId: ({ requestId }) => requestId, costUsd: ({ usage }) => (usage ? costOf(model, usage) : null), failed: ({ error }) => error !== null },
    );
    if (!reply.error || rejectedBy(reply, { [param]: value }) !== param) continue;
    const rule = { model, param, status: 400, message: reply.error.message, learnedAt: reply.at, runId: trace.runId };
    await learnRejectedParam(rule);
    trace.record("RejectedParam", rule);
    trace.memory({ action: "write", store: "rejected_params", detail: `Learned that ${model} rejects \`${param}\`.`, count: 1, fromRun: null });
    learned.push(rule);
  }
  return learned;
}
