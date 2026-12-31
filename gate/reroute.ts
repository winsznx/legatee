import { writeFileSync } from "node:fs";
import { z } from "zod";

process.loadEnvFile(".env");
const Reply = z.looseObject({
  modelVersion: z.string().optional(),
  responseId: z.string().optional(),
  error: z.looseObject({ message: z.string() }).optional(),
});

async function ask(model: string, attempt = 1): Promise<object> {
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply with the single word: ready" }] }] }),
      signal: AbortSignal.timeout(50_000),
    });
    const reply = Reply.parse(await response.json());
    return {
      asked: model,
      at: new Date().toISOString(),
      status: response.status,
      answeredBy: reply.modelVersion ?? null,
      responseId: reply.responseId ?? null,
      error: reply.error?.message.slice(0, 260) ?? null,
    };
  } catch (error) {
    if (attempt < 3 && error instanceof TypeError) return ask(model, attempt + 1);
    return { asked: model, error: String(error) };
  }
}

const results = await Promise.all(
  ["gemini-3.5-flash", "gemini-3.7-flash", "gemini-4-argon", "gemini-3.8-flash", "gemini-3.6-flash"].map((id) => ask(id)),
);
writeFileSync("data/raw/gate/05-reroute.json", JSON.stringify(results, null, 2));
process.stdout.write(results.map((result) => `${JSON.stringify(result)}\n`).join(""));
