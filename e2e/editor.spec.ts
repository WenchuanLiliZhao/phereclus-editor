import { expect, test, type Page } from "@playwright/test";

type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

const alphaBeta: Doc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Alpha" }] },
    { type: "paragraph", content: [{ type: "text", text: "Beta" }] },
  ],
};

const emptyParagraph: Doc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const mentionPrompt: Doc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "@" }] }],
};

declare global {
  interface Window {
    __demo?: {
      getDoc: () => Doc;
      setDoc: (doc: Doc) => void;
    };
  }
}

async function setDoc(page: Page, doc: Doc) {
  await page.evaluate((value) => window.__demo?.setDoc(value), doc);
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toBe(JSON.stringify(doc));
  await expect(page.locator(".ProseMirror")).toBeVisible();
}

function firstParagraph(page: Page) {
  return page.getByTestId("tiptap-editor").locator("p").first();
}

async function docText(page: Page): Promise<string> {
  return (await page.getByTestId("doc-json").textContent()) ?? "";
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#/editor");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
});

test("an edit stays in the first paragraph and undo restores the source", async ({ page }) => {
  await setDoc(page, alphaBeta);
  await firstParagraph(page).click();
  await page.keyboard.type("X");
  await expect.poll(() => docText(page)).toContain("AlphaX");
  const edited = await docText(page);
  expect(edited).toContain("Beta");
  expect(edited).not.toContain('"text":"Alpha"');

  await page.keyboard.press("Meta+z");
  await expect.poll(() => docText(page)).toContain('"text":"Alpha"');
  const restored = await page.evaluate(() => window.__demo?.getDoc());
  expect(JSON.stringify(restored)).toContain('"text":"Alpha"');
  expect(JSON.stringify(restored)).not.toContain("AlphaX");
});

test("Enter adds a paragraph and the following paragraph remains", async ({ page }) => {
  await setDoc(page, alphaBeta);
  await firstParagraph(page).click();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.getByTestId("tiptap-editor").locator("p").count())
    .toBeGreaterThanOrEqual(3);
  const next = await docText(page);
  expect(next).toContain("Alpha");
  expect(next).toContain("Beta");
});

test("a typed heading marker becomes a heading", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.type("# Hello");
  await expect.poll(() => page.getByTestId("tiptap-editor").locator("h1").count()).toBe(1);
  const doc = await page.evaluate(() => window.__demo?.getDoc());
  expect(JSON.stringify(doc)).toContain('"type":"heading"');
});

test("dragging a text selection across paragraphs stays a text selection", async ({ page }) => {
  await setDoc(page, alphaBeta);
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
  await setDoc(page, alphaBeta);
  await firstParagraph(page).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await expect.poll(() => docText(page)).not.toContain("Alpha");
  await expect.poll(() => docText(page)).toContain("Beta");
});

test("mention menu inserts a bare issue mention", async ({ page }) => {
  await setDoc(page, mentionPrompt);
  await expect(page.getByTestId("mention-menu")).toBeVisible();
  await firstParagraph(page).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => docText(page)).toContain("@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a");
  const doc = await page.evaluate(() => window.__demo?.getDoc());
  expect(JSON.stringify(doc)).toContain('"type":"mention"');
  expect(JSON.stringify(doc)).toContain('"id":"@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a"');
});

test("pastes plain text into the paragraph", async ({ page }) => {
  await setDoc(page, alphaBeta);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(async () => navigator.clipboard.writeText("QQ"));
  await firstParagraph(page).click();
  await page.keyboard.press("Meta+v");
  await expect.poll(() => docText(page)).toContain("QQ");
  const next = await docText(page);
  expect(next).toContain("Beta");
});
