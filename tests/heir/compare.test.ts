import { beforeEach, expect, test, vi } from "vitest";
import { Budget } from "@/lib/guard/spend";
import { compareChunk, type HeirRequest } from "@/lib/pipeline/heir";
import type { ParityRow } from "@/lib/schemas/heir";
import { memoryTrace, rejected, reply } from "../support";

const { askHeir, heir } = vi.hoisted(() => ({ askHeir: vi.fn(), heir: { heirPrefix: "", testament: [] as { row: number; input: string; answer: string }[], parity: [] as ParityRow[] } }));
vi.mock("@/lib/providers/heir", async (original) => ({ ...(await original<object>()), askHeir }));
vi.mock("@/lib/store/queries", () => ({
  readHeir: async () => ({ heir, owner: null }),
  changeHeir: async (_: string, change: object) => void Object.assign(heir, change),
}));

const request = { slug: "case", adapter: "case-1" } as HeirRequest;
const compare = () => compareChunk(request, 0, memoryTrace().trace, Budget.fixed(1));

beforeEach(() => {
  askHeir.mockReset();
  heir.parity = [];
  heir.testament = [1, 2, 3].map((row) => ({ row, input: `message ${row}`, answer: "card_lost" }));
});

test("one failed row keeps the others, and the next try asks only for that row", async () => {
  askHeir.mockResolvedValueOnce(reply("card_lost")).mockResolvedValueOnce(rejected(503, "busy")).mockResolvedValueOnce(reply("card_found"));
  await expect(compare()).rejects.toThrow("The heir host failed on row 2: busy");
  expect(heir.parity.map(({ row, matched }) => [row, matched])).toEqual([[1, true], [3, false]]);

  askHeir.mockReset().mockResolvedValue(reply("card_lost"));
  expect(await compare()).toBe(-1);
  expect(askHeir).toHaveBeenCalledTimes(1);
  expect(heir.parity.map(({ row }) => row)).toEqual([1, 2, 3]);
});
