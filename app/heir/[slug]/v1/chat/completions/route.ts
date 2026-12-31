import { z } from "zod";
import { bearerFrom, heirForKey } from "@/lib/heir/access";
import { renderPrompt } from "@/lib/heir/render";
import { readBody, refuse } from "@/lib/http";
import { askHeir } from "@/lib/providers/heir";
import { Message } from "@/lib/schemas/replay";

export const maxDuration = 120;

const Body = z.object({
  messages: z.array(Message).min(1).max(50),
  max_tokens: z.number().int().positive().max(1024).optional(),
  max_completion_tokens: z.number().int().positive().max(1024).optional(),
  temperature: z.number().min(0).max(2).optional(),
  stream: z.literal(false).optional(),
});

export async function POST(request: Request, { params }: RouteContext<"/heir/[slug]/v1/chat/completions">) {
  const { slug } = await params;
  const heir = await heirForKey(slug, bearerFrom(request));
  if (!heir) return refuse(401, "invalid_api_key", "That key doesn't match this heir.", { "www-authenticate": "Bearer" });
  if (!heir.adapter) return refuse(503, "heir_not_loaded", "This heir isn't loaded yet.");
  const body = await readBody(request, Body);
  if (!body) return refuse(400, "invalid_request_error", "Send messages with a role and text content, without streaming.");
  const { messages, max_tokens, max_completion_tokens, temperature } = body;
  const maxTokens = max_completion_tokens ?? max_tokens;
  const reply = await askHeir(heir.adapter, [{ role: "user", content: renderPrompt(heir.heirPrefix, messages) }], {
    ...(maxTokens && { max_tokens: maxTokens }),
    ...(temperature !== undefined && { temperature }),
  });
  if (reply.error) return refuse(502, "heir_error", reply.error.message);
  const usage = reply.usage ?? { input: 0, cached: 0, output: 0 };
  return Response.json({
    id: `chatcmpl-${reply.requestId ?? crypto.randomUUID()}`,
    object: "chat.completion",
    created: Math.floor(Date.parse(reply.at) / 1000),
    model: heir.slug,
    choices: [{ index: 0, message: { role: "assistant", content: reply.text.trim() }, finish_reason: "stop" }],
    usage: { prompt_tokens: usage.input, completion_tokens: usage.output, total_tokens: usage.input + usage.output },
  });
}
