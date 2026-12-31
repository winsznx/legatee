import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

interface Message {
  role: string;
  content: string;
}

interface Config {
  slug: string;
  model: string;
  heir: string;
  shadow: string;
  cutover: string;
  sampleRate: number;
}

const config: Config = JSON.parse(readFileSync(new URL("./legatee.json", import.meta.url), "utf8"));

async function post(url: string, body: unknown): Promise<Response> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.LEGATEE_HEIR_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Legatee answered ${response.status}`);
  return response;
}

export async function askHeir(messages: Message[]): Promise<string> {
  const reply: { choices: { message: { content: string } }[] } = await (
    await post(`${config.heir}/chat/completions`, { model: config.model, messages })
  ).json();
  return reply.choices[0]?.message.content ?? "";
}

async function shadow(messages: Message[], old: string): Promise<void> {
  const heir = await askHeir(messages);
  const pair = { requestId: randomUUID(), input: messages.at(-1)?.content ?? "", old, heir };
  await post(config.shadow, { heir: config.slug, pairs: [pair] });
}

/** The old model answers until the cutover date, the heir from it. askOld is your existing call. */
export async function answer(messages: Message[], askOld: (messages: Message[]) => Promise<string>): Promise<string> {
  if (new Date().toISOString().slice(0, 10) >= config.cutover) return askHeir(messages);
  const old = await askOld(messages);
  if (Math.random() < config.sampleRate) shadow(messages, old).catch(() => undefined);
  return old;
}
