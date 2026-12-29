import { expect, test } from "vitest";
import { StatusKind } from "@/lib/schemas/status";

test("status vocabulary is closed", () => {
  expect(StatusKind.safeParse("retired").success).toBe(true);
  expect(StatusKind.safeParse("verified").success).toBe(false);
});
