import { expect, test } from "@playwright/test";

test("a canvas figure renders, reads under the pointer, and selects as one block", async ({ page }) => {
  await page.goto("/#/figure");
  const figure = page.getByTestId("figure-node");
  const canvas = figure.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(page.getByText("No difference.")).toBeVisible();

  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas has no box");
  await page.mouse.move(box.x + box.width * 0.32, box.y + box.height * 0.55);
  await expect(figure).toContainText("°C");

  await canvas.click({ position: { x: box.width * 0.7, y: box.height * 0.5 } });
  await expect(figure).toHaveAttribute("data-state", "selected");
  await page.waitForTimeout(300);
  await expect(figure).toHaveAttribute("data-state", "selected");

  await page.keyboard.press("Backspace");
  await expect(figure).toHaveCount(0);
  await expect(page.getByTestId("figure-markdown")).not.toContainText("::figure");
});
