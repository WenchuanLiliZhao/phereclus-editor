import { expect, test, type Page } from "@playwright/test";

async function setSource(page: Page, text: string) {
  await page.evaluate((value) => window.__demo?.setSource(value), text);
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toBe(text);
}

function firstParagraph(page: Page) {
  return page.getByTestId("tiptap-editor").locator("p").first();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#/compare");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
});

test("an edit stays in the first paragraph and undo restores the source", async ({ page }) => {
  const source = "Alpha\n\nBeta\n";
  await setSource(page, source);
  await firstParagraph(page).click();
  await page.keyboard.type("X");
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toContain("AlphaX");
  const edited = await page.getByTestId("tiptap-markdown").textContent();
  expect(edited).toContain("Beta");
  expect(edited).not.toBe(source);

  await page.keyboard.press("Meta+z");
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toBe(source);
  expect(await page.evaluate(() => window.__demo?.getMarkdown())).toBe(source);
});

test("Enter adds a paragraph and the following paragraph remains", async ({ page }) => {
  const source = "Alpha\n\nBeta\n";
  await setSource(page, source);
  await firstParagraph(page).click();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.getByTestId("tiptap-editor").locator("p").count())
    .toBeGreaterThanOrEqual(3);
  const next = await page.getByTestId("tiptap-markdown").textContent();
  expect(next).toContain("Alpha");
  expect(next).toContain("Beta");
});

test("converts the paragraph into a heading", async ({ page }) => {
  await setSource(page, "Alpha\n");
  await page.getByTestId("convert-heading").click();
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toContain("## Alpha");
});

test("a typed heading marker becomes a heading", async ({ page }) => {
  await setSource(page, "\n");
  await firstParagraph(page).click();
  await page.keyboard.type("# Hello");
  await expect.poll(() => page.getByTestId("tiptap-editor").locator("h1").count()).toBe(1);
});

test("dragging a text selection across paragraphs stays a text selection", async ({ page }) => {
  await setSource(page, "Alpha\n\nBeta\n");
  const paragraphs = page.getByTestId("tiptap-editor").locator("p");
  const first = await paragraphs.nth(0).boundingBox();
  const second = await paragraphs.nth(1).boundingBox();
  if (!first || !second) throw new Error("missing paragraphs");
  await page.mouse.move(first.x + 8, first.y + 8);
  await page.mouse.down();
  await page.mouse.move(second.x + 24, second.y + 8);
  await page.mouse.up();
  const selected = await page.evaluate(() => window.getSelection()?.toString() ?? "");
  expect(selected).toMatch(/Alpha|lpha/);
  expect(selected).toMatch(/Beta|Bet/);
  expect(selected).toMatch(/\n/);
});

test("Escape selects the block and Backspace deletes it", async ({ page }) => {
  await setSource(page, "Alpha\n\nBeta\n");
  await firstParagraph(page).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).not.toContain("Alpha");
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toContain("Beta");
});

test("mention menu inserts a bare issue mention", async ({ page }) => {
  await setSource(page, "@\n");
  await expect(page.getByTestId("mention-menu")).toBeVisible();
  await firstParagraph(page).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toContain(
    "@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a",
  );
});

test("pastes plain text into the paragraph", async ({ page }) => {
  const source = "Alpha\n\nBeta\n";
  await setSource(page, source);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(async () => navigator.clipboard.writeText("QQ"));
  await firstParagraph(page).click();
  await page.keyboard.press("Meta+v");
  await expect.poll(() => page.getByTestId("tiptap-markdown").textContent()).toContain("QQ");
  const next = await page.getByTestId("tiptap-markdown").textContent();
  expect(next).toContain("Beta");
});
