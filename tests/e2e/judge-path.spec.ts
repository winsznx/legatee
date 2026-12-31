import { expect, test, type Page } from "@playwright/test";
import { cases, heir, home, labelWords, run, scan } from "../../content/copy";

const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("the heir case: result first, ask both models, then the misses", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/of 300/).first()).toBeInViewport();
  await expect(page.getByText(labelWords.stand_in).first()).toBeInViewport();
  await fits(page);
  await page.getByRole("link", { name: home.hero.openHeir }).click();
  await expect(page.getByText(heir.standIn)).toBeVisible();
  await page.locator("#try button[type=button]").first().click();
  await page.getByRole("button", { name: heir.tryIt.ask }).click();
  await expect(page.getByText(heir.tryIt.same).or(page.getByText(heir.tryIt.different))).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#misses")).toContainText(/Heir matched the old model on \d+ of 300 held-out rows\./);
  await fits(page);
});

test("a case: inventory, evidence and five cases run live", async ({ page }) => {
  await page.goto("/cases");
  await page.getByRole("link", { name: /ask\.py/ }).first().click();
  await expect(page.getByRole("heading", { name: cases.sections.evidence })).toBeVisible();
  await fits(page);
  await page.getByRole("button", { name: cases.rerun }).click();
  await expect(page.getByRole("button", { name: cases.rerun })).toBeEnabled({ timeout: 90_000 });
  await expect(page.getByText(new RegExp(`^${cases.now}`))).toHaveCount(5);
});

test("a pasted repo gets its inventory, and its trace has five filled tabs", async ({ page }) => {
  await page.goto("/scan");
  await page.getByLabel(scan.inputLabel).fill("https://github.com/pengfeng/ask.py");
  await page.getByRole("button", { name: scan.submit, exact: true }).click();
  await expect(page.getByRole("region", { name: scan.result })).toContainText("gpt-4o-mini", { timeout: 60_000 });
  await fits(page);
  await page.getByRole("link", { name: scan.openTrace }).click();
  for (const tab of Object.values(run.tabs)) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tabpanel")).not.toBeEmpty();
    await fits(page);
  }
});

test("every page answers and fits", async ({ page }) => {
  for (const path of ["/schedule", "/routing", "/records", "/memory", "/tools", "/guardrails", "/heir", "/connect", "/docs", "/docs/cli"]) {
    expect((await page.goto(path))?.status(), path).toBe(200);
    await fits(page);
  }
});
