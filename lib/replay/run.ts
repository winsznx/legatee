import { codeStep } from "../agents/router";
import { mapLimit } from "../concurrency";
import { costOf } from "../guard/prices";
import { SpendCapError, type Budget } from "../guard/spend";
import { providerNames } from "../format";
import type { CaseResult, JudgeOpinion, ProviderReply, RejectedParam, ReplayCase, SavedAnswer } from "../schemas/replay";
import type { SeenReroute } from "../schemas/scan";
import type { BaselineKind, Provider } from "../schemas/status";
import type { Trace } from "../trace/record";
import { searchTool } from "../providers/google";
import { takeGoogleSlot } from "../providers/pace";
import { askModel, type ProviderKeys } from "./ask";
import { firstFailure, sameContent } from "./checks";
import { judgeAll } from "./judge";
import { rejectedBy, withoutRejected } from "./rejected";
import { rerouteSeen } from "./reroute";
import { decide, notRun } from "./verdict";

export interface Pair {
  provider: Provider;
  from: string;
  to: string;
}

export interface RunnerContext {
  pair: Pair;
  keys: ProviderKeys;
  trace: Trace;
  budget: Budget;
  rejected: Map<string, RejectedParam>;
  withoutSearch: boolean;
  onReroute?: (seen: SeenReroute) => Promise<void>;
  onRejected?: (rule: RejectedParam) => Promise<void>;
}

const concurrency: Record<Provider, number> = { openai: 6, anthropic: 4, google: 2 };
const longestWaitSeconds = 60;

const overloadedWaitSeconds = 15;

export class RateLimitedError extends Error {}
class ProviderDownError extends Error {}

const isTimeout = (error: unknown) => error instanceof Error && error.name === "TimeoutError";

async function retryTimeout<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isTimeout(error)) throw error;
    return work();
  }
}

const pause = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));

export async function callOnce(context: RunnerContext, model: string, replay: ReplayCase): Promise<ProviderReply> {
  const { pair, keys, trace, budget, rejected } = context;
  const key = keys[pair.provider];
  if (!key) throw new Error(`No ${pair.provider} key`);
  const tools = context.withoutSearch ? replay.tools.filter((tool) => tool.name !== searchTool) : replay.tools;
  const send = async (params: ReplayCase["params"]) => {
    budget.check(budget.replayPayer);
    if (pair.provider === "google") await takeGoogleSlot();
    return trace.tool(
      "provider.call",
      { model, case: replay.id, params, messages: replay.messages.length, tools: tools.map((tool) => tool.name) },
      () => askModel(pair.provider, model, { ...replay, params, tools }, key),
      {
        preview: (reply) => reply.error?.message ?? (reply.text || JSON.stringify(reply.toolCalls)),
        requestId: (reply) => reply.requestId,
        costUsd: (reply) => (reply.usage ? costOf(model, reply.usage) : null),
        payer: budget.replayPayer,
        failed: (reply) => reply.error !== null,
      },
    );
  };
  const known = (params: ReplayCase["params"]) => withoutRejected(model, params, rejected);

  let reply = await retryTimeout(() => send(known(replay.params)));
  if (reply.status === 429) {
    const seconds = Math.min(reply.retryAfterSeconds ?? 20, longestWaitSeconds);
    trace.guardrail({ rule: "rate_limit", subject: model, reason: `${providerNames[pair.provider]} asked us to wait ${seconds} s. Waited once.` });
    await pause(seconds);
    reply = await send(known(replay.params));
    if (reply.status === 429) throw new RateLimitedError(`${providerNames[pair.provider]} is still limiting ${model}`);
  }
  if (reply.status >= 500) {
    trace.guardrail({ rule: "rate_limit", subject: model, reason: `${model} answered ${reply.status}. Waited ${overloadedWaitSeconds} s, once.` });
    await pause(overloadedWaitSeconds);
    reply = await send(known(replay.params));
    if (reply.status >= 500) throw new ProviderDownError(`${model} answered ${reply.status} twice, so this case says nothing about it.`);
  }
  if (reply.usage) budget.add(costOf(model, reply.usage), budget.replayPayer);
  const param = rejectedBy(reply, replay.params);
  if (param) {
    const rule = { model, param, status: 400, message: reply.error?.message ?? "", learnedAt: reply.at, runId: trace.runId };
    rejected.set(`${model}:${param}`, rule);
    trace.record("RejectedParam", rule);
    trace.memory({ action: "write", store: "rejected_params", detail: `Learned that ${model} rejects \`${param}\`.`, count: 1, fromRun: null });
    await context.onRejected?.(rule);
  }
  const seen = rerouteSeen(reply);
  if (seen) await context.onReroute?.(seen);
  return reply;
}

export type Baselines = ReadonlyMap<string, { answer: SavedAnswer; runId: string }>;

export async function replayAll(
  context: RunnerContext,
  cases: readonly ReplayCase[],
  baselines: Baselines,
  oldAnswers: boolean,
): Promise<CaseResult[]> {
  const { pair, keys, trace, budget } = context;
  let stopped: string | null = keys[pair.provider] ? null : `No ${providerNames[pair.provider]} key was set for this run.`;
  let oldGone = !oldAnswers;

  interface Reply {
    replay: ReplayCase;
    kind: BaselineKind;
    old: ProviderReply | null;
    next: ProviderReply | null;
    down?: string;
  }

  const stopFor = (error: unknown): string => {
    if (error instanceof SpendCapError) {
      trace.guardrail({ rule: "spend", subject: error.scope, reason: error.message });
      return `${error.message}.`;
    }
    if (error instanceof RateLimitedError) return `${error.message}.`;
    if (isTimeout(error)) return `${providerNames[pair.provider]} didn't answer in time, twice.`;
    throw error;
  };

  const replies = await mapLimit(cases, concurrency[pair.provider], async (replay): Promise<Reply> => {
    const saved = baselines.get(replay.hash)?.answer ?? null;
    let old = saved;
    try {
      if (!stopped && !old && !oldGone) {
        const reply = await callOnce(context, pair.from, replay);
        if (reply.status === 404 || reply.status === 410) oldGone = true;
        else if (!reply.error) old = reply;
      }
      const next = stopped ? null : await callOnce(context, pair.to, replay);
      return { replay, old, next, kind: saved ? "recorded" : old ? "paired" : "none" };
    } catch (error) {
      if (error instanceof ProviderDownError) return { replay, old, next: null, kind: saved ? "recorded" : old ? "paired" : "none", down: error.message };
      stopped = stopFor(error);
      return { replay, old, next: null, kind: saved ? "recorded" : old ? "paired" : "none" };
    }
  });

  const failures = new Map(replies.map(({ replay, old, next }) => [replay.id, next && firstFailure(replay, old, next)]));
  const unsettled = replies.flatMap(({ replay, old, next }) =>
    old && next && !failures.get(replay.id) && !sameContent(replay, old, next) ? [{ replay, old, next }] : [],
  );
  let opinions = new Map<string, JudgeOpinion[]>();
  try {
    opinions = await judgeAll(pair.provider, unsettled, trace, budget);
  } catch (error) {
    stopped = stopFor(error);
  }
  const judged = new Set(unsettled.map(({ replay }) => replay.id));

  const results = replies.map(({ replay, old, next, kind, down }) => {
    if (!next) return notRun(replay, down ?? stopped ?? "", kind, old);
    const given = opinions.get(replay.id) ?? [];
    if (judged.has(replay.id) && given.length < 2) return { ...notRun(replay, "The judge couldn't answer in both orders.", kind, old), next };
    const failure = failures.get(replay.id) ?? null;
    if (!judged.has(replay.id)) {
      const rule = failure ? `Decided by the ${failure.name} check.` : "Every code check passed.";
      trace.route(codeStep("Examiner", `Check ${replay.id}`, { rule }));
    }
    return decide({ replay, baseline: kind, old, next, failure, opinions: given });
  });
  for (const result of results) trace.record("CaseResult", result);
  return results;
}
