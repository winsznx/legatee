import { z } from "zod";
import { refuse, readBody } from "@/lib/http";
import { bearerFrom, heirForKey } from "@/lib/heir/access";
import { sameAnswer } from "@/lib/heir/parity";
import { redact } from "@/lib/guard/redact";
import { addShadowPairs } from "@/lib/store/queries";

const Body = z.object({
  heir: z.string(),
  pairs: z
    .array(z.object({ requestId: z.string().max(100), input: z.string().max(20_000), old: z.string().max(20_000), heir: z.string().max(20_000) }))
    .min(1)
    .max(50),
});

export async function POST(request: Request) {
  const body = await readBody(request, Body);
  if (!body) return refuse(400, "bad_request", "Send a heir and its pairs.");
  if (!(await heirForKey(body.heir, bearerFrom(request)))) return refuse(401, "unauthorized", "That key doesn't match this heir.");
  const at = new Date().toISOString();
  await addShadowPairs(
    body.heir,
    body.pairs.map(({ requestId, input, old, heir }) => ({ requestId, input: redact(input), old: redact(old), heir: redact(heir), matched: sameAnswer(old, heir), at })),
  );
  return Response.json({ received: body.pairs.length }, { status: 202 });
}
