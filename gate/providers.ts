import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";

process.loadEnvFile(".env");
const out = "data/raw/gate";
const prompt = "Reply with the single word: ready";

interface Call {
  name: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  expect: number;
}

const Reply = z.looseObject({
  model: z.string().optional(),
  modelVersion: z.string().optional(),
  responseId: z.string().optional(),
  shutdown_date: z.string().nullable().optional(),
  usage: z.unknown().optional(),
  usageMetadata: z.unknown().optional(),
  error: z.unknown().optional(),
  data: z.array(z.looseObject({ id: z.string() })).optional(),
  models: z.array(z.looseObject({ id: z.string() })).optional(),
});

const openai = (path: string, expect: number, body?: unknown): Call => ({
  name: `openai ${path}`,
  url: `https://api.openai.com/v1${path}`,
  headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
  body,
  expect,
});
const openaiChat = (model: string) => ({
  ...openai("/chat/completions", 200, { model, messages: [{ role: "user", content: prompt }] }),
  name: `openai chat ${model}`,
});
const anthropic = (model: string, expect: number, version = "2023-06-01", extra = {}): Call => ({
  name: `anthropic ${model} ${version}${Object.keys(extra).join()}`,
  url: "https://api.anthropic.com/v1/messages",
  headers: { "x-api-key": process.env.ANTHROPIC_API_KEY ?? "", "anthropic-version": version },
  body: { model, max_tokens: 64, messages: [{ role: "user", content: prompt }], ...extra },
  expect,
});
const google = (model: string): Call => ({
  name: `google ${model}`,
  url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
  headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
  body: { contents: [{ role: "user", parts: [{ text: prompt }] }] },
  expect: 200,
});
const adaption = (path: string): Call => ({
  name: `adaption ${path}`,
  url: `https://api.prod.adaptionlabs.ai/api/v1${path}`,
  headers: { authorization: `Bearer ${process.env.ADAPTION_API_KEY}` },
  expect: 200,
});

const gates: Record<string, { key: string; calls: Call[] }> = {
  "03-openai": {
    key: "OPENAI_API_KEY",
    calls: [
      openai("/models/gpt-4.1-mini", 200),
      openaiChat("gpt-4.1-mini-2025-04-14"),
      openaiChat("gpt-4o-mini-2024-07-18"),
      openaiChat("gpt-6-luna"),
      openai("/fine_tuning/jobs", 410),
      openai("/models", 200),
    ],
  },
  "04-anthropic": {
    key: "ANTHROPIC_API_KEY",
    calls: [
      anthropic("claude-sonnet-4-5-20250929", 404),
      anthropic("claude-opus-4-5-20251101", 200),
      anthropic("claude-opus-5-6", 200),
      anthropic("claude-sonnet-5-6", 200),
      anthropic("claude-haiku-5-5", 200),
      anthropic("claude-opus-5-6", 400, "2026-10-21", { temperature: 0.2 }),
    ],
  },
  "05-google": {
    key: "GEMINI_API_KEY",
    calls: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-carbon"].map(google),
  },
  "07-adaption": { key: "ADAPTION_API_KEY", calls: [adaption("/models"), adaption("/autoscientist/models")] },
  "10-together": {
    key: "TOGETHER_API_KEY",
    calls: [
      {
        name: "together models",
        url: "https://api.together.xyz/v1/models",
        headers: { authorization: `Bearer ${process.env.TOGETHER_API_KEY}` },
        expect: 200,
      },
    ],
  },
};

async function send(call: Call, attempt = 1): Promise<{ response: Response; text: string; ms: number }> {
  try {
    return await sendOnce(call);
  } catch (error) {
    if (attempt === 4 || !(error instanceof TypeError)) throw error;
    return send(call, attempt + 1);
  }
}

async function sendOnce(call: Call) {
  const started = Date.now();
  const response = await fetch(call.url, {
    method: call.body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...call.headers },
    body: call.body ? JSON.stringify(call.body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  return { response, text, ms: Date.now() - started };
}

async function run(call: Call) {
  let sent = await send(call);
  const wait = Number(sent.response.headers.get("retry-after"));
  if (sent.response.status === 429 && wait > 0 && wait <= 60) {
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    sent = await send(call);
  }
  const { response, text, ms } = sent;
  const json: unknown = (() => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  })();
  const parsed = Reply.safeParse(Array.isArray(json) ? { data: json } : json);
  const reply = parsed.success ? parsed.data : {};
  return {
    name: call.name,
    at: new Date().toISOString(),
    status: response.status,
    pass: response.status === call.expect,
    ms,
    requestId: response.headers.get("x-request-id") ?? response.headers.get("request-id") ?? reply.responseId ?? null,
    answeredBy: reply.modelVersion ?? reply.model ?? null,
    shutdownDate: reply.shutdown_date ?? null,
    usage: reply.usage ?? reply.usageMetadata ?? null,
    error: response.ok ? null : (reply.error ?? text.slice(0, 500)),
    ids: (reply.data ?? reply.models)?.map((model) => model.id) ?? null,
    models: call.name.endsWith("autoscientist/models") ? json : undefined,
  };
}

mkdirSync(out, { recursive: true });
await Promise.all(
  Object.entries(gates).map(async ([gate, { key, calls }]) => {
    if (!process.env[key]) return process.stdout.write(`${gate}: blocked, ${key} is empty\n`);
    const settled = await Promise.allSettled(calls.map(run));
    const results = settled.map((outcome, index) =>
      outcome.status === "fulfilled"
        ? outcome.value
        : { name: calls[index]?.name, pass: false, status: 0, error: String(outcome.reason) },
    );
    for (const result of results) {
      const line = { ...result, usage: undefined, models: undefined, ids: "ids" in result ? result.ids?.length : null };
      process.stdout.write(`${JSON.stringify(line)}\n`);
    }
    writeFileSync(`${out}/${gate}.json`, JSON.stringify(results, null, 2));
  }),
);
