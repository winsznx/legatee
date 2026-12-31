import { codeStep } from "../agents/router";
import { stamp } from "../format";
import { redact } from "../guard/redact";
import { installationFor, repoToken } from "../github/app";
import { CheckoutError, withCheckout } from "../scan/checkout";
import { gatherContext } from "../scan/context";
import { inspect, type Inspection } from "../scan/inspect";
import { buildInventory, countByStatus } from "../scan/inventory";
import { currentSchedules } from "../schedule/snapshot";
import type { Inventory } from "../schemas/scan";
import { runningScans, seenReroutes, updateRun } from "../store/queries";
import type { Trace } from "../trace/record";
import { scan as copy } from "../../content/copy";

export interface Checkout {
  inventory: Inventory;
  texts: Record<string, string>;
  context: Record<string, string>;
}

export async function checkOut(repo: string, trace: Trace, { withContext = false, asOwner = false } = {}): Promise<Checkout> {
  const installation = asOwner ? await installationFor(repo) : null;
  const token = installation ? await repoToken(repo, installation, false) : null;
  const started = Date.now();
  const reading = currentSchedules(trace);
  const { inspection, context } = await withCheckout(repo, token, trace, async (source) => {
    const inspection = await trace.tool("repo.read", { repo }, () => inspect(source), {
      preview: ({ files, skipped, hits }) => `${files.length} files read, ${skipped.length} skipped, ${hits.length} model IDs`,
    });
    noteRefusals(inspection, trace);
    trace.route(
      codeStep("Surveyor", "Read the repo", {
        message: copy.steps.cloned(repo, inspection.commit.slice(0, 7), inspection.files.length, inspection.skipped.length),
        durationMs: Date.now() - started,
      }),
    );
    await trace.flush();
    return { inspection, context: withContext ? await gatherContext(source, inspection) : {} };
  });
  const files = new Set(inspection.hits.map((hit) => hit.file)).size;
  trace.route(codeStep("Surveyor", "Find model IDs", { message: copy.steps.found(inspection.hits.length, files), durationMs: Date.now() - started }));
  await trace.flush();

  const reads = await reading;
  const oldest = reads.map(({ snapshot }) => snapshot.fetchedAt).sort()[0] ?? new Date().toISOString();
  trace.route(codeStep("Registrar", "Read the schedules", { message: copy.steps.schedules(stamp(oldest)), durationMs: Date.now() - started }));
  const inventory = buildInventory(repo, inspection, reads, await seenReroutes());
  const counts = countByStatus(inventory.findings);
  for (const finding of inventory.findings) trace.record("Finding", finding);
  const listed = inventory.findings.filter((finding) => finding.status === "rerouted" && !finding.seen);
  for (const modelId of new Set(listed.map((finding) => finding.modelId))) {
    trace.guardrail({ rule: "unverified", subject: modelId, reason: `No live call showed a reroute of ${modelId}, so it says "Listed".` });
  }
  trace.route(
    codeStep("Registrar", "Classify every ID", {
      message: copy.steps.counts(counts.retired, counts.rerouted, counts.dying + counts.no_successor, counts.fine),
      durationMs: Date.now() - started,
    }),
  );
  const texts = Object.fromEntries(Object.entries(inspection.texts).map(([file, text]) => [file, redact(text)]));
  return { inventory, texts, context };
}

function noteRefusals({ skipped }: Inspection, trace: Trace): void {
  for (const { file, reason } of skipped.slice(0, 50)) {
    trace.guardrail(
      reason === "secret"
        ? { rule: "secrets", subject: file, reason: `Skipped \`${file}\`: secret file.` }
        : { rule: "size", subject: file, reason: `Skipped \`${file}\`: over 1 MB.` },
    );
  }
  trace.guardrail({ rule: "no_execution", subject: "checkout", reason: "Read the files. Installed, imported and ran nothing from the repo." });
}

const slots = 3;
const longestWaitMs = 60_000;

export async function scanRepo(runId: string, repo: string, asOwner: boolean, trace: Trace): Promise<void> {
  const waitUntil = Date.now() + longestWaitMs;
  while ((await runningScans()) >= slots && Date.now() < waitUntil) await new Promise((resolve) => setTimeout(resolve, 2000));
  await updateRun(runId, { status: "running" });
  try {
    const { inventory } = await checkOut(repo, trace, { asOwner });
    await trace.flush();
    await updateRun(runId, { status: "succeeded", summary: { kind: "scan", inventory } });
  } catch (error) {
    const known = error instanceof CheckoutError;
    if (known && error.reason === "too_large") trace.guardrail({ rule: "size", subject: repo, reason: "The repo is over 200 MB or took over a minute to clone." });
    await trace.flush();
    await updateRun(runId, { status: "failed", error: known ? error.reason : error instanceof Error ? error.message : String(error) });
  }
}
