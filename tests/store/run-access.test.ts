import { beforeEach, expect, test, vi } from "vitest";
import { loadRun } from "@/lib/run-access";

const { readRun, runOwner, savedRun, readSession } = vi.hoisted(() => ({ readRun: vi.fn(), runOwner: vi.fn(), savedRun: vi.fn(), readSession: vi.fn() }));
vi.mock("@/lib/store/queries", () => ({ readRun, runOwner }));
vi.mock("@/lib/store/saved", () => ({ savedRun }));
vi.mock("@/lib/auth/session", () => ({ readSession }));

const document = { run: { id: "r1" }, events: [] };

beforeEach(() => {
  readRun.mockResolvedValue(document);
  runOwner.mockResolvedValue("someone");
  savedRun.mockResolvedValue(null);
  readSession.mockResolvedValue(null);
});

test("a run someone owns opens for that person only", async () => {
  expect(await loadRun("r1")).toBeNull();
  readSession.mockResolvedValue({ login: "someone-else" });
  expect(await loadRun("r1")).toBeNull();
  readSession.mockResolvedValue({ login: "someone" });
  expect(await loadRun("r1")).toEqual({ document, replayed: false });
});

test("an owned run its owner published in the repo opens for everyone, as a replay", async () => {
  savedRun.mockResolvedValue(document);
  expect(await loadRun("r1")).toEqual({ document, replayed: true });
});
