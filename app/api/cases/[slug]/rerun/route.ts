import { after } from "next/server";
import { cases as copy, heir as heirCopy } from "@/content/copy";
import { caseRun } from "@/lib/case-runs";
import { takeTurn, visitorId } from "@/lib/guard/limits";
import { Budget, SpendCapError } from "@/lib/guard/spend";
import { refuse, refuseWithoutStore } from "@/lib/http";
import { newId } from "@/lib/ids";
import { rerunCases } from "@/lib/pipeline/rerun";
import { serverKeys } from "@/lib/replay/ask";
import { createRun, updateRun } from "@/lib/store/queries";
import { Trace } from "@/lib/trace/record";

export const maxDuration = 300;

export async function POST(request: Request, { params }: RouteContext<"/api/cases/[slug]/rerun">) {
  const { slug } = await params;
  const found = await caseRun(slug);
  if (!found) return refuse(404, "case_not_found", slug);
  const missing = refuseWithoutStore();
  if (missing) return missing;
  const { migration, run: saved } = found;
  if (!serverKeys()[migration.provider]) return refuse(503, "paused", copy.states.resting);
  const turn = await takeTurn("rerun", visitorId(request));
  if (!turn.allowed) return turn.scope === "visitor" ? refuse(429, "visitor_limit", heirCopy.states.visitorLimit(turn.limit)) : refuse(503, "paused", copy.states.resting);
  const budget = await Budget.open({ capUsd: 0.1 });
  try {
    budget.check();
  } catch (error) {
    if (error instanceof SpendCapError) return refuse(503, "paused", copy.states.resting);
    throw error;
  }
  const id = newId();
  await createRun({ id, kind: "rerun", subject: slug });
  after(async () => {
    const trace = new Trace(id);
    await updateRun(id, { status: "running" });
    try {
      const results = await rerunCases(migration, trace, budget);
      await trace.flush();
      await updateRun(id, { status: "succeeded", summary: { kind: "rerun", caseSlug: slug, ofRun: saved.id, results } });
    } catch (error) {
      await trace.flush();
      await updateRun(id, { status: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  });
  return Response.json({ id }, { status: 202 });
}
