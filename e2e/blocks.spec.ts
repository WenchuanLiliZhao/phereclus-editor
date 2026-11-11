import { expect, test } from "@playwright/test";

test("editing a callout tone rewrites the directive", async ({ page }) => {
  await page.goto("/#/blocks");
  await expect(page.getByTestId("callout-source")).toContainText("tone=note");
  await page.getByTestId("callout-editing").getByLabel("Callout tone").selectOption("warning");
  await expect(page.getByTestId("callout-source")).toContainText("tone=warning");
  await expect(page.getByTestId("issue-lookup")).toHaveText("Spare key");
});

test("slash menu inserts a callout and ignores an IME enter", async ({ page }) => {
  await page.goto("/#/compare");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
  await page.evaluate(() => window.__demo?.setSource("/\n"));
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toBe("/\n");
  await expect(page.getByTestId("slash-menu")).toBeVisible();

  const composing = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="tiptap-editor"] .ProseMirror');
    if (!(root instanceof HTMLElement)) return "missing";
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    Object.defineProperty(event, "isComposing", { value: true });
    Object.defineProperty(event, "keyCode", { value: 229 });
    root.dispatchEvent(event);
    return root.textContent ?? "";
  });
  expect(composing).toContain("/");
  await expect(page.getByTestId("tiptap-markdown")).not.toContainText(":::callout");

  await page.getByTestId("tiptap-editor").locator(".ProseMirror").click();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("tiptap-markdown")).toContainText(":::callout{tone=note}");
});
