import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, generateText, NoObjectGeneratedError, Output } from "ai";
import type { z } from "zod";
import { costOf } from "../guard/prices";
import { takeGoogleSlot } from "../providers/pace";
import type { Budget } from "../guard/spend";
import type { AgentName } from "../schemas/run";
import type { Trace } from "../trace/record";
import type { AgentModel } from "./router";

export class AgentBlockedError extends Error {}

interface Question<T> {
  agent: AgentName;
  tool?: "agent.ask" | "judge.compare";
  models: readonly AgentModel[];
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  accept?: (answer: T) => string | null;
}

const timeoutMs = 60_000;

function languageModel({ provider, id }: AgentModel) {
  return provider === "openai"
    ? createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(id)
    : createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY })(id);
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const longestWaitMs = 60_000;
const overloadedWaitMs = 10_000;

function waitFor(error: unknown): number | null {
  if (!APICallError.isInstance(error)) return null;
  if (error.statusCode === 503) return overloadedWaitMs;
  if (error.statusCode !== 429) return null;
  const seconds = Number(error.responseHeaders?.["retry-after"]) || Number(/retry in ([\d.]+)s/i.exec(error.responseBody ?? "")?.[1]);
  return Math.min((seconds || 30) * 1000, longestWaitMs);
}

const isBusy = (error: unknown) =>
  (APICallError.isInstance(error) && [404, 429, 500, 503].includes(error.statusCode ?? 0)) || (error instanceof Error && error.name === "TimeoutError");

export async function askAgent<T>(
  { agent, tool = "agent.ask", models, schema, system, prompt, accept }: Question<T>,
  trace: Trace,
  budget: Budget,
): Promise<{ answer: T; model: string }> {
  let busy: unknown = null;
  let waited = false;
  for (const model of models) {
    let complaint: string | null = null;
    try {
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        budget.check();
        const reply = await trace.tool(
          tool,
          { agent, model: model.id, attempt, promptCharacters: prompt.length },
          async () => {
            const text = complaint ? `${prompt}\n\nYour last answer was refused: ${complaint}` : prompt;
            if (model.provider === "google") await takeGoogleSlot();
            try {
              return await ask(model, schema, system, text);
            } catch (error) {
              const wait = waitFor(error);
              if (wait === null || waited) throw error;
              waited = true;
              trace.guardrail({ rule: "rate_limit", subject: model.id, reason: `Busy. Waited ${Math.round(wait / 1000)} s, once.` });
              await pause(wait);
              return ask(model, schema, system, text);
            }
          },
          {
            preview: (result) => (result.answer === null ? (result.problem ?? "") : JSON.stringify(result.answer)),
            requestId: (result) => result.requestId,
            costUsd: (result) => result.costUsd,
            failed: (result) => result.answer === null,
          },
        );
        budget.add(reply.costUsd ?? 0);
        complaint = reply.answer === null ? reply.problem : (accept?.(reply.answer) ?? null);
        if (reply.answer !== null && complaint === null) return { answer: reply.answer, model: model.id };
      }
    } catch (error) {
      if (!isBusy(error)) throw error;
      busy = error;
      continue;
    }
    trace.guardrail({ rule: "schema", subject: `${agent} on ${model.id}`, reason: `Blocked after one retry: ${complaint}` });
    throw new AgentBlockedError(complaint ?? "No usable answer");
  }
  const reason = busy instanceof Error ? busy.message : "No model answered";
  trace.guardrail({ rule: "rate_limit", subject: agent, reason });
  throw new AgentBlockedError(reason);
}

async function ask<T>(model: AgentModel, schema: z.ZodType<T>, system: string, prompt: string) {
  try {
    const result = await generateText({
      model: languageModel(model),
      output: Output.object({ schema }),
      system,
      prompt,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(timeoutMs),
    });
    return {
      answer: result.output,
      problem: null,
      requestId: result.response.id ?? null,
      costUsd: priceUsage(model, result.usage),
    };
  } catch (error) {
    if (!NoObjectGeneratedError.isInstance(error)) throw error;
    return {
      answer: null,
      problem: error.message,
      requestId: error.response?.id ?? null,
      costUsd: error.usage ? priceUsage(model, error.usage) : null,
    };
  }
}

function priceUsage(
  model: AgentModel,
  usage: { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number } },
): number | null {
  return costOf(model.id, {
    input: usage.inputTokens ?? 0,
    cached: usage.inputTokenDetails?.cacheReadTokens ?? 0,
    output: usage.outputTokens ?? 0,
  });
}
