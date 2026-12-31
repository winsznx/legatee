import { z } from "zod";
import { heir as copy } from "@/content/copy";
import { codeStep } from "@/lib/agents/router";
import { takeTurn, visitorId } from "@/lib/guard/limits";
import { costOf } from "@/lib/guard/prices";
import { Budget, SpendCapError } from "@/lib/guard/spend";
import { sameAnswer } from "@/lib/heir/parity";
import { renderPrompt } from "@/lib/heir/render";
import { oldModelPrompt } from "@/lib/heir/old-model";
import { loadHeir } from "@/lib/heir/load";
import { readBody, refuse, refuseWithoutStore } from "@/lib/http";
import { newId } from "@/lib/ids";
import { askHeir, HeirUnreachableError } from "@/lib/providers/heir";
import { chat } from "@/lib/providers/openai";
import type { ProviderReply } from "@/lib/schemas/replay";
import { createRun, heirOwner, updateRun } from "@/lib/store/queries";
import { Trace } from "@/lib/trace/record";

export const maxDuration = 90;

const Body = z.object({ input: z.string().trim().min(1).max(1000) });

const shown = (reply: ProviderReply | null) =>
  reply && { text: reply.text.trim(), error: reply.error?.message ?? null, status: reply.status, latencyMs: reply.latencyMs, answeredBy: reply.answeredBy, at: reply.at };

export async function POST(request: Request, { params }: RouteContext<"/api/heir/[slug]/ask">) {
  const { slug } = await params;
  const [body, found] = [await readBody(request, Body), await loadHeir(slug)];
  if (!found?.heir.adapter) return refuse(404, "heir_not_found", slug);
  if (!body) return refuse(400, "bad_request", copy.states.emptyInput);
  const missing = refuseWithoutStore();
  if (missing) return missing;
  const turn = await takeTurn("ask", visitorId(request));
  if (!turn.allowed) return refuse(429, "visitor_limit", turn.scope === "visitor" ? copy.states.visitorLimit(turn.limit) : copy.states.resting);
  const { heir } = found;
  const key = process.env.OPENAI_API_KEY;
  const id = newId();
  await createRun({ id, kind: "ask", subject: slug, owner: (await heirOwner(slug)) ?? undefined });
  const trace = new Trace(id);
  const budget = await Budget.open();
  const oldAnswers = heir.shutdown > new Date().toISOString().slice(0, 10) && key;

  const askOld = async (): Promise<ProviderReply | null> => {
    if (!oldAnswers) return null;
    try {
      budget.check();
    } catch (error) {
      if (!(error instanceof SpendCapError)) throw error;
      trace.guardrail({ rule: "spend", subject: error.scope, reason: error.message });
      return null;
    }
    const system = await oldModelPrompt(heir);
    return trace.tool(
      "provider.call",
      { model: heir.oldModel, input: body.input },
      () => chat({ model: heir.oldModel, key, messages: [{ role: "system", content: system }, { role: "user", content: body.input }], params: { temperature: 0 } }),
      {
        preview: ({ text, error }) => error?.message ?? text,
        requestId: ({ requestId }) => requestId,
        costUsd: ({ usage }) => (usage ? costOf(heir.oldModel, usage) : null),
        failed: ({ error }) => error !== null,
      },
    );
  };
  const askNew = async (): Promise<ProviderReply | null> => {
    try {
      return await trace.tool(
        "heir.ask",
        { adapter: heir.adapter, input: body.input },
        () => askHeir(heir.adapter ?? slug, [{ role: "user", content: renderPrompt(heir.heirPrefix, [{ role: "user", content: body.input }]) }]),
        { preview: ({ text, error }) => error?.message ?? text, failed: ({ error }) => error !== null },
      );
    } catch (error) {
      if (error instanceof HeirUnreachableError || (error instanceof Error && (error.name === "TimeoutError" || error instanceof TypeError))) return null;
      throw error;
    }
  };

  const [old, next] = await Promise.all([askOld(), askNew()]);
  const same = old && next && !old.error && !next.error ? sameAnswer(old.text, next.text) : null;
  trace.route(codeStep("Steward", "Ask both", { message: same === null ? null : same ? "Same answer." : "Different answers." }));
  await trace.flush();
  await updateRun(id, { status: "succeeded", summary: { kind: "ask", slug } });
  return Response.json({ id, old: shown(old), heir: next?.error ? null : shown(next), same });
}
