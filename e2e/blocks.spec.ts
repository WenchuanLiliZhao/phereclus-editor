import { expect, test } from "@playwright/test";

test("editing a callout tone rewrites the directive", async ({ page }) => {
  await page.goto("/#/blocks");
  await expect(page.getByTestId("callout-source")).toContainText("tone=note");
  await page.getByTestId("callout-editing").getByLabel("Callout tone").selectOption("warning");
  await expect(page.getByTestId("callout-source")).toContainText("tone=warning");
  await expect(page.getByTestId("issue-lookup")).toHaveText("Spare key");
});
