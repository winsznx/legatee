import { codeStep } from "@/lib/agents/router";
import { costOf } from "@/lib/guard/prices";
import { askModel, serverKeys } from "@/lib/replay/ask";
import { probeParameters } from "@/lib/replay/probe";
import { rerouteSeen } from "@/lib/replay/reroute";
import { changesBetween, currentSchedules } from "@/lib/schedule/snapshot";
import type { ScheduleChange } from "@/lib/schemas/run";
import { Provider } from "@/lib/schemas/status";
import { latestSnapshots, saveReroute, updateRun } from "@/lib/store/queries";
import { traced } from "./trace";

export async function scheduleWorkflow(runId: string) {
  "use workflow";
  try {
    const { since, changes } = await readStep(runId);
    await reroutesStep(runId);
    await probeStep(runId);
    await finishStep(runId, since, changes);
  } catch (error) {
    await failStep(runId, error instanceof Error ? error.message : String(error));
  }
}

async function readStep(runId: string): Promise<{ since: string | null; changes: ScheduleChange[] }> {
  "use step";
  await updateRun(runId, { status: "running" });
  return traced(runId, {}, async (trace) => {
    const last = await Promise.all(Provider.options.map((provider) => latestSnapshots(provider, 1)));
    const reads = await currentSchedules(trace, { force: true });
    const changes = reads.flatMap(({ snapshot }, index) => {
      const before = last[index]?.[0];
      return before ? changesBetween(before, snapshot) : [];
    });
    trace.route(codeStep("Registrar", "Compare with the last read", { message: `${changes.length} changes` }));
    const since = last.flatMap(([snapshot]) => (snapshot ? [snapshot.fetchedAt] : [])).sort()[0] ?? null;
    return { since, changes };
  });
}

const askable = 6;

async function reroutesStep(runId: string): Promise<void> {
  "use step";
  await traced(runId, {}, async (trace) => {
    const keys = serverKeys();
    for (const provider of Provider.options) {
      const key = keys[provider];
      const [snapshot] = await latestSnapshots(provider, 1);
      if (!key || !snapshot) continue;
      const routed = snapshot.entries.filter((entry) => entry.reroute).slice(0, askable);
      for (const { modelId } of routed) {
        const question = { api: "chat" as const, messages: [{ role: "user" as const, content: "Reply with the word ready." }], tools: [], responseFormat: null, params: {} };
        const reply = await trace.tool("provider.model", { model: modelId }, () => askModel(provider, modelId, question, key), {
          preview: ({ answeredBy, error }) => (answeredBy ? `Answered by ${answeredBy}` : (error?.message ?? "")),
          requestId: ({ requestId }) => requestId,
          costUsd: ({ usage }) => (usage ? costOf(modelId, usage) : null),
          failed: ({ error }) => error !== null,
        });
        const seen = rerouteSeen(reply);
        if (seen) await saveReroute(provider, seen, runId);
        trace.route(
          codeStep("Runner", `Ask for ${modelId}`, {
            message: seen ? `Asked ${seen.asked}, answered by ${seen.answeredBy}` : (reply.error?.message ?? `Answered by ${reply.answeredBy}`),
          }),
        );
      }
    }
  });
}
reroutesStep.maxRetries = 0;

async function probeStep(runId: string): Promise<void> {
  "use step";
  await traced(runId, {}, async (trace) => {
    const { openai } = serverKeys();
    if (openai) await probeParameters("openai", "gpt-6-luna", openai, trace);
  });
}
probeStep.maxRetries = 0;

async function finishStep(runId: string, since: string | null, changes: ScheduleChange[]): Promise<void> {
  "use step";
  await updateRun(runId, { status: "succeeded", summary: { kind: "schedule", since, changes } });
}

async function failStep(runId: string, error: string): Promise<void> {
  "use step";
  await updateRun(runId, { status: "failed", error });
}
