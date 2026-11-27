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
  await expect.poll(() => page.getByTestId("tiptap-editor").locator("h2").count()).toBe(1);
  const doc = await page.evaluate(() => window.__demo?.getDoc());
  expect(JSON.stringify(doc)).toContain('"type":"heading"');
});

test("dragging beside a statement head selects the words of that line", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "statement",
        attrs: { kind: "axiom", id: "ax" },
        content: [
          { type: "statementName", content: [{ type: "text", text: "Schema" }] },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Let phi be a formula whose variables are among the first." }],
          },
        ],
      },
      { type: "paragraph" },
    ],
  });
  const name = await page.locator("[data-statement-name]").boundingBox();
  if (!name) throw new Error("missing name");
  const y = name.y + name.height / 2;
  const start = name.x + name.width + 16;
  await page.mouse.move(start, y);
  await page.mouse.down();
  await page.mouse.move(start + 90, y, { steps: 8 });
  await page.mouse.up();
  const selected = await page.evaluate(() => window.getSelection()?.toString() ?? "");
  expect(selected.length).toBeGreaterThan(2);
  await expect(page.locator(".block-selected")).toHaveCount(0);
});

test("dragging a text selection across paragraphs stays a text selection", async ({ page }) => {
  await setDoc(page, alphaBeta);
  const paragraphs = page.getByTestId("tiptap-editor").locator("p");
  const first = await paragraphs.nth(0).boundingBox();
  if (!first) throw new Error("missing paragraphs");
  const into = await paragraphs.nth(1).evaluate((paragraph) => {
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    const box = range.getBoundingClientRect();
    return { x: box.x + Math.max(box.width - 1, 0), y: box.y + box.height / 2 };
  });
  await page.mouse.move(first.x + 8, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(into.x, into.y);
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
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByPlaceholder("Search").focus();
  await page.keyboard.press("ArrowDown");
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

test("Command-E opens a formula field and does not mark the text as code", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.type("Hello");
  await firstParagraph(page).click({ clickCount: 3 });
  await page.keyboard.press("Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await expect(page.getByTestId("math-source")).toHaveValue("Hello");
  const stored = await docText(page);
  expect(stored).toContain('"type":"inlineMath"');
  expect(stored).toContain('"latex":"Hello"');
  expect(stored).not.toContain('"type":"code"');
});

test("a typed formula is previewed before it is stored, and one undo restores the previous source", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  const inserted = await docText(page);
  expect(inserted).toContain('"latex":""');
  await page.keyboard.type("x^2");
  const formula = page.locator(".tiptap-mathematics-render");
  await expect(formula.locator("mjx-container")).toBeVisible();
  expect(await docText(page)).toBe(inserted);
  const drawn = await formula.boundingBox();
  const field = await page.getByTestId("math-source").boundingBox();
  if (!drawn || !field) throw new Error("The formula or its field has no box.");
  expect(field.y).toBeGreaterThanOrEqual(drawn.y + drawn.height - 1);

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  await expect.poll(() => docText(page)).toContain('"latex":"x^2"');
  await page.keyboard.press("Meta+z");
  await expect.poll(() => docText(page)).toContain('"latex":""');
});

test("Shift-Command-E inserts a block formula", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Shift+Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await expect.poll(() => docText(page)).toContain('"type":"blockMath"');
  await page.keyboard.type("a+b");
  await page.keyboard.press("Escape");
  await expect.poll(() => docText(page)).toContain('"latex":"a+b"');
});

test("clearing a formula keeps the region and the field", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.type("ab");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await expect(page.getByTestId("math-source")).toHaveValue("");
  await expect(page.locator(".tiptap-mathematics-render[data-empty='true']")).toHaveText("Formula");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  await expect.poll(() => docText(page)).toContain('"type":"inlineMath"');
  await expect.poll(() => docText(page)).toContain('"latex":""');
  await expect(page.locator(".tiptap-mathematics-render[data-empty='true']")).toHaveText("Formula");
});

test("clearing a block formula keeps the block and the field", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Shift+Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.type("ab");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await expect(page.getByTestId("math-source")).toHaveValue("");
  await expect(page.locator(".tiptap-mathematics-render[data-type='block-math'][data-empty='true']")).toHaveText("Formula");
  expect(await docText(page)).toContain('"type":"blockMath"');
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  await expect.poll(() => docText(page)).toContain('"type":"blockMath"');
  await expect.poll(() => docText(page)).toContain('"latex":""');
  await expect(page.locator(".tiptap-mathematics-render[data-type='block-math'][data-empty='true']")).toHaveText("Formula");
});

test("clicking a formula opens its stored source", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Meta+e");
  await page.keyboard.type("a+b");
  await page.keyboard.press("Escape");
  await expect.poll(() => docText(page)).toContain('"latex":"a+b"');
  await page.locator("mjx-container").click();
  await expect(page.getByTestId("math-source")).toHaveValue("a+b");
});

test("the slash menu filters, chooses a formula, and Escape leaves the slash", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  const before = await page.getByTestId("tiptap-editor").evaluate((element) => element.getBoundingClientRect().height);
  await page.keyboard.type("\\");
  await expect(page.getByRole("menu")).toBeVisible();
  const after = await page.getByTestId("tiptap-editor").evaluate((element) => element.getBoundingClientRect().height);
  expect(Math.abs(after - before)).toBeLessThan(1);
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(await docText(page)).toContain('"text":"\\\\"');

  await page.keyboard.press("Backspace");
  await page.keyboard.type("\\");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  expect(await docText(page)).toContain('"text":"\\\\"');
  await page.getByPlaceholder("Search").fill("block");
  await expect(page.getByRole("menuitem")).toHaveCount(1);
  await expect(page.getByRole("menuitem", { name: "Block math" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await expect.poll(() => docText(page)).toContain('"type":"blockMath"');
  expect(await docText(page)).not.toContain('"text":"\\\\"');
});

test("the slash menu inserts a quotation in the roman of the reading", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.type("\\");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.getByPlaceholder("Search").fill("quotation");
  await expect(page.getByRole("menuitem")).toHaveCount(1);
  await expect(page.getByRole("menuitem", { name: "Quotation" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.type("Quoted");
  await expect.poll(() => docText(page)).toContain('"type":"blockquote"');
  const stored = await docText(page);
  expect(stored).not.toContain('"text":"\\\\"');
  expect(stored).toContain('"text":"Quoted"');

  const quote = page.locator(".ProseMirror blockquote");
  await expect(quote).toContainText("Quoted");
  const metrics = await quote.evaluate((element) => {
    const style = getComputedStyle(element);
    const probe = document.createElement("div");
    probe.style.width = style.getPropertyValue("--article-indent");
    element.append(probe);
    const indent = getComputedStyle(probe).width;
    probe.remove();
    return { fontStyle: style.fontStyle, paddingLeft: style.paddingLeft, marginLeft: style.marginLeft, indent };
  });
  expect(metrics.fontStyle).toBe("normal");
  expect(metrics.paddingLeft).toBe(metrics.indent);
  expect(metrics.marginLeft).toBe("0px");
});

test("an unreadable source keeps the note off the page until the field closes", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Meta+e");
  await page.keyboard.type("\\nope");
  await expect(page.getByTestId("math-error")).toHaveText("This formula cannot be read.");
  await expect(page.locator(".ProseMirror mjx-merror")).toHaveCount(0);
  await expect(page.locator(".tiptap-mathematics-render[data-empty='true']")).toHaveText("Formula");
  await page.keyboard.press("Escape");
  await expect.poll(() => docText(page)).toContain('"latex":"\\\\nope"');
  await expect(page.locator(".tiptap-mathematics-render")).toContainText("\\nope");
  await expect(page.locator(".tiptap-mathematics-render[data-empty='true']")).toHaveCount(0);
});

test("Enter after a block formula indents a new paragraph, and Backspace returns the continuation", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Shift+Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.type("x");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  await expect(page.locator(".tiptap-mathematics-render.ProseMirror-selectednode")).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("where x is real");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Enter");

  const paragraph = page.locator(".ProseMirror .tiptap-mathematics-render[data-type='block-math'] + p");
  await expect
    .poll(async () => paragraph.evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent)))
    .toBeGreaterThan(0);
  const opened = await docText(page);
  expect(opened).toContain('"opens":true');
  expect(opened).toContain("where x is real");

  await page.keyboard.press("Backspace");
  await expect
    .poll(async () => paragraph.evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent)))
    .toBe(0);
  const closed = await docText(page);
  expect(closed).not.toContain('"opens":true');
  expect(closed).toContain('"type":"blockMath"');
  expect(closed).toContain("where x is real");

  await page.keyboard.press("Backspace");
  await expect(page.locator(".tiptap-mathematics-render.ProseMirror-selectednode")).toHaveCount(1);
  const selected = await docText(page);
  expect(selected).toContain('"type":"blockMath"');
  expect(selected).toContain("where x is real");

  await page.keyboard.press("Meta+z");
  await expect.poll(() => docText(page)).toContain('"opens":true');
  await expect
    .poll(async () => paragraph.evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent)))
    .toBeGreaterThan(0);
  expect(await docText(page)).toContain("where x is real");
});

test("Backspace after a list continues the paragraph, and Enter indents it", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }] },
        ],
      },
      { type: "paragraph" },
    ],
  });
  const paragraph = page.locator(".ProseMirror > ul + p");
  await paragraph.click();
  await page.keyboard.type("where x is real");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");

  await expect
    .poll(async () => paragraph.evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent)))
    .toBe(0);
  const continued = await docText(page);
  expect(continued).toContain('"continues":true');
  expect(continued).toContain("where x is real");

  await page.keyboard.press("Enter");
  await expect
    .poll(async () => paragraph.evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent)))
    .toBeGreaterThan(0);
});

test("Command-Return leaves a block formula in the following sentence", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await firstParagraph(page).click();
  await page.keyboard.press("Shift+Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.type("x");
  await page.keyboard.press("Meta+Enter");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  const sentence = page.locator(".ProseMirror .tiptap-mathematics-render[data-type='block-math'] + p");
  await expect(sentence).toHaveCount(1);
  await expect.poll(async () => sentence.evaluate((element) => element.getAttribute("data-opens"))).toBeNull();
  await expect.poll(async () => sentence.evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent))).toBe(0);
  const left = await docText(page);
  expect(left).toContain('"type":"blockMath"');
  expect(left).toContain('"latex":"x"');
  expect(left).not.toContain('"opens":true');
  await page.keyboard.type("where");
  await expect.poll(() => docText(page)).toContain("where");

  await setDoc(page, {
    type: "doc",
    content: [
      { type: "blockMath", attrs: { latex: "a" } },
      { type: "paragraph", attrs: { opens: true }, content: [{ type: "text", text: "Next." }] },
    ],
  });
  await page.locator(".tiptap-mathematics-render[data-type='block-math']").click();
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.press("Meta+Enter");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  const following = page.locator(".ProseMirror .tiptap-mathematics-render[data-type='block-math'] + p");
  await expect(following).toHaveText("");
  await expect.poll(async () => following.evaluate((element) => element.getAttribute("data-opens"))).toBeNull();
  const opened = page.locator(".ProseMirror p[data-opens='true']");
  await expect(opened).toHaveText("Next.");
  expect(await docText(page)).toContain('"opens":true');
});

test("the last line keeps 370px under it when the caret is at the foot", async ({ page }) => {
  await expect.poll(async () =>
    page.locator("[data-live-reading]").evaluate((element) => getComputedStyle(element).paddingBottom),
  ).toBe("370px");

  const lines: Doc[] = Array.from({ length: 80 }, (_, index) => ({
    type: "paragraph",
    content: [{ type: "text", text: `Line ${index}` }],
  }));
  await setDoc(page, { type: "doc", content: lines });

  await page.evaluate(() => {
    const paragraph = document.querySelector(".ProseMirror p");
    const scroller = document.scrollingElement;
    if (!(paragraph instanceof HTMLElement) || !scroller) return;
    const rect = paragraph.getBoundingClientRect();
    scroller.scrollTop += rect.bottom - window.innerHeight + 8;
  });
  await firstParagraph(page).click();
  const before = await page.evaluate(() => document.querySelector(".ProseMirror p")?.getBoundingClientRect().bottom ?? 0);
  await page.keyboard.type("x");
  await expect.poll(() => docText(page)).toContain("Line 0x");
  const after = await page.evaluate(() => document.querySelector(".ProseMirror p")?.getBoundingClientRect().bottom ?? 0);
  expect(Math.abs(after - before)).toBeLessThan(40);

  await page.locator(".ProseMirror p").last().click();
  await page.evaluate(() => {
    const paragraphs = document.querySelectorAll(".ProseMirror p");
    const last = paragraphs[paragraphs.length - 1];
    const scroller = document.scrollingElement;
    if (!(last instanceof HTMLElement) || !scroller) return;
    const rect = last.getBoundingClientRect();
    scroller.scrollTop += rect.bottom - window.innerHeight + 8;
  });
  await page.keyboard.type("z");
  await expect.poll(() => docText(page)).toContain("Line 79z");
  await expect.poll(async () =>
    page.evaluate(() => {
      const paragraphs = document.querySelectorAll(".ProseMirror p");
      const last = paragraphs[paragraphs.length - 1];
      if (!(last instanceof HTMLElement)) return 0;
      return window.innerHeight - last.getBoundingClientRect().bottom;
    }),
  ).toBeGreaterThanOrEqual(360);
});

test("a box drawn in the sheet selects the blocks it covers", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Alpha" }] },
      { type: "paragraph", content: [{ type: "text", text: "Beta" }] },
      { type: "paragraph", content: [{ type: "text", text: "Gamma" }] },
    ],
  });
  const first = page.locator(".ProseMirror p").nth(0);
  const third = page.locator(".ProseMirror p").nth(2);
  const start = await first.boundingBox();
  const end = await third.boundingBox();
  if (!start || !end) throw new Error("missing boxes");
  await page.mouse.move(start.x + 8, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + 8, end.y + end.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator(".block-selected")).toHaveCount(0);

  await page.mouse.move(start.x + 200, end.y + end.height + 80);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y + start.height / 2, { steps: 8 });
  const box = await page.getByTestId("block-marquee-box").boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(end.y + end.height - start.y);
  expect(box?.width ?? 0).toBeGreaterThan(150);
  await expect(page.locator(".block-selected")).toHaveCount(3);
  await page.mouse.up();
  await expect(page.getByTestId("block-marquee-box")).toHaveCount(0);
  await expect(page.locator(".block-selected")).toHaveCount(3);

  await page.mouse.move(start.x + 200, end.y + end.height + 80);
  await page.mouse.down();
  await page.mouse.move(start.x + 220, end.y + end.height + 120, { steps: 4 });
  await expect(page.locator(".block-selected")).toHaveCount(0);
  await page.mouse.up();

  // Beside the sheet, in the room the page leaves around it.
  const sheet = await page.locator("[data-sheet]").boundingBox();
  if (!sheet) throw new Error("missing sheet");
  expect(sheet.x).toBeGreaterThan(8);
  await page.mouse.move(sheet.x - 8, end.y + end.height + 40);
  await page.mouse.down();
  await page.mouse.move(sheet.x - 8, start.y + start.height / 2, { steps: 6 });
  await expect(page.getByTestId("block-marquee-box")).toHaveCount(1);
  await expect(page.locator(".block-selected")).toHaveCount(3);
  await page.mouse.up();

  const x = start.x - 20;
  await page.mouse.move(x, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, end.y + end.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".block-selected")).toHaveCount(3);
  await page.keyboard.press("Backspace");
  await expect.poll(() => docText(page)).not.toContain("Alpha");
  const cleared = await docText(page);
  expect(cleared).not.toContain("Beta");
  expect(cleared).not.toContain("Gamma");
});
