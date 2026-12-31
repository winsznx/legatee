import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import type { TraceEvent } from "@/lib/schemas/run";
import { db } from "@/lib/store/db";
import * as t from "@/lib/store/schema";
import {
  addCost,
  addEvents,
  countEvents,
  countRoutedModels,
  createRun,
  latestEvents,
  latestEventsPerName,
  latestRun,
  learnRejectedParam,
  readRun,
  rejectedParamsFor,
  sampleRecords,
  spentToday,
  toolLatencies,
  updateRun,
} from "@/lib/store/queries";
import { at } from "../support";

const url = process.env.TEST_DATABASE_URL;
const mark = `t${Date.now()}`;
const [open, hidden] = [`${mark}-open`, `${mark}-hidden`];
const repo = `someone/${mark}`;

const eventsOf = (name: string): TraceEvent[] => [
  { kind: "record", at, type: "ReplayCase", data: { from: name } },
  { kind: "route", at, data: { step: name, agent: "Runner", model: name, rule: "", message: null, durationMs: null } },
  { kind: "tool", at, data: { tool: "provider.call", input: name, outputHash: null, outputBytes: 0, preview: name, durationMs: 1, status: "ok", requestId: null, costUsd: null } },
  { kind: "guardrail", at, data: { rule: "spend", subject: name, reason: name } },
  { kind: "memory", at, data: { action: "read", store: "baseline", detail: name, count: 1, fromRun: null } },
];

describe.skipIf(!url)("with a database", () => {
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url);
    await createRun({ id: open, kind: "migrate", subject: repo });
    await createRun({ id: hidden, kind: "migrate", subject: repo, owner: "someone" });
    await addEvents(open, eventsOf(open));
    await addEvents(hidden, eventsOf(hidden));
    await Promise.all([open, hidden].map((id) => updateRun(id, { status: "succeeded" })));
  });

  afterAll(async () => {
    await db().delete(t.events).where(inArray(t.events.runId, [open, hidden]));
    await db().delete(t.rejectedParams).where(eq(t.rejectedParams.model, mark));
    await db().delete(t.runs).where(inArray(t.runs.id, [open, hidden]));
    vi.unstubAllEnvs();
  });

  test("no trait page shows an event from a run someone owns", async () => {
    const kinds = ["record", "route", "tool", "guardrail", "memory"] as const;
    const pages = JSON.stringify(
      await Promise.all([...kinds.flatMap((kind) => [latestEvents(kind, 50), latestEventsPerName(kind, 50)]), sampleRecords(), countRoutedModels()]),
    );
    expect(pages).toContain(open);
    expect(pages).not.toContain(hidden);
  });

  test("counts leave owned runs out", async () => {
    const calls = async () => [(await countEvents("tool")).find(({ name }) => name === "provider.call")?.count, (await toolLatencies()).find(({ tool }) => tool === "provider.call")?.calls];
    const before = await calls();
    await addEvents(hidden, eventsOf(hidden));
    expect(await calls()).toEqual(before);
  });

  test("an owner's earlier run is found for that owner only", async () => {
    expect((await latestRun("migrate", repo))?.id).toBe(open);
    expect((await latestRun("migrate", repo, "someone"))?.id).toBe(hidden);
    expect(await latestRun("migrate", repo, "someone-else")).toBeNull();
  });

  test("a parameter learned in an owned run is used by that run only", async () => {
    await learnRejectedParam({ model: mark, param: "seed", status: 400, message: "not supported", learnedAt: at, runId: hidden });
    expect(await rejectedParamsFor([mark])).toEqual([]);
    expect(await rejectedParamsFor([mark], hidden)).toHaveLength(1);
  });

  test("a call on the owner's key adds to the run and not to the day", async () => {
    const before = await spentToday();
    await addCost(hidden, 0.5, "owner");
    expect(await spentToday()).toBe(before);
    expect((await readRun(hidden))?.run.costUsd).toBe(0.5);
  });
});
