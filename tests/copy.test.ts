import { expect, test } from "vitest";
import * as cli from "@/cli/copy";
import { heir, home, scan } from "@/content/copy";

test("counts agree with their nouns", () => {
  expect(heir.comparison.matched(268, 300)).toBe("Heir matched the old model on 268 of 300 held-out rows.");
  expect(home.hero.misses(32)).toBe("32 misses, all listed");
  expect(home.hero.misses(1)).toContain("1 miss,");
  expect(scan.firstToGo("gpt-4.1-mini", "Jan 14, 2027", 17)).toBe("First to go: gpt-4.1-mini on Jan 14, 2027. 17 days.");
  expect(cli.scan.summary(14, 5, "Jan 14, 2027", "gpt-4.1-mini", "src/classify.ts:41")).toBe(
    "14 model IDs. 5 dying, first on Jan 14, 2027 (gpt-4.1-mini in src/classify.ts:41).",
  );
});

test("the stand-in sentence names what the old model is", () => {
  expect(heir.standIn).toMatch(/^Stand-in\. .*gpt-4\.1-mini.*Banking77.*not a customer's fine-tune\.$/);
});
