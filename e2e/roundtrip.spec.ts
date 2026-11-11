import { expect, test } from "@playwright/test";

test("remark-naive rewrites a setext heading and identity does not", async ({ page }) => {
  await page.goto("/#/roundtrip");
  await page.getByLabel("Source").fill("Field notes\n===\n");

  await page.getByLabel("Adapter").selectOption("identity");
  await expect.poll(() => page.getByTestId("serialized").textContent()).toBe("Field notes\n===\n");
  await expect(page.getByTestId("diff-same")).toBeVisible();

  await page.getByLabel("Adapter").selectOption("remark-naive");
  await expect.poll(() => page.getByTestId("serialized").textContent()).toBe("# Field notes\n");
  await expect(page.getByTestId("diff")).toBeVisible();
});
