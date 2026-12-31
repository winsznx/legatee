import { Budget } from "@/lib/guard/spend";
import { readRun } from "@/lib/store/queries";
import { Trace } from "@/lib/trace/record";

export async function traced<T>(runId: string, options: { capUsd?: number; ownKey?: boolean }, work: (trace: Trace, budget: Budget) => Promise<T>): Promise<T> {
  const trace = new Trace(runId);
  const spentUsd = (await readRun(runId))?.run.costUsd ?? 0;
  const budget = await Budget.open({ ...options, spentUsd });
  try {
    return await work(trace, budget);
  } finally {
    await trace.flush();
  }
}
