import { expect, test, type Locator, type Page } from "@playwright/test";

type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

const emptyParagraph: Doc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const alphaBeta: Doc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Alpha" }] },
    { type: "paragraph", content: [{ type: "text", text: "Beta" }] },
  ],
};

function statementDoc(id: string, body: Doc[], name = "Name"): Doc {
  return {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Above" }] },
      {
        type: "statement",
        attrs: { kind: "theorem", id },
        content: [{ type: "statementName", content: [{ type: "text", text: name }] }, ...body],
      },
      { type: "paragraph", content: [{ type: "text", text: "Below" }] },
    ],
  };
}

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

function editor(page: Page) {
  return page.getByTestId("tiptap-editor");
}

async function readDoc(page: Page): Promise<Doc> {
  const doc = await page.evaluate(() => window.__demo?.getDoc() ?? null);
  if (doc === null) throw new Error("The lab document is missing.");
  return doc;
}

async function caretPlace(page: Page): Promise<"name" | "statement" | "outside"> {
  return page.evaluate(() => {
    const node = document.getSelection()?.anchorNode ?? null;
    const element = node instanceof Element ? node : (node?.parentElement ?? null);
    if (element?.closest("[data-statement-name]")) return "name";
    if (element?.closest("[data-statement]")) return "statement";
    return "outside";
  });
}

async function paragraphText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const node = document.getSelection()?.anchorNode ?? null;
    const element = node instanceof Element ? node : (node?.parentElement ?? null);
    return element?.closest("p")?.textContent ?? "";
  });
}

function textOf(node: Doc | undefined): string {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  return (node.content ?? []).map((child) => textOf(child)).join("");
}

function visit(node: Doc, found: Doc[]) {
  if (node.type === "statement") found.push(node);
  for (const child of node.content ?? []) visit(child, found);
}

function statementsOf(doc: Doc): Doc[] {
  const found: Doc[] = [];
  visit(doc, found);
  return found;
}

function referencesOf(doc: Doc): Doc[] {
  const found: Doc[] = [];
  const walk = (node: Doc) => {
    if (node.type === "statementRef") found.push(node);
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return found;
}

function statementOf(doc: Doc): Doc {
  const found = statementsOf(doc);
  if (found.length !== 1 || found[0] === undefined) {
    throw new Error(`Expected one statement, found ${found.length}: ${outline(doc).join(" | ")}`);
  }
  return found[0];
}

function labelOf(node: Doc): string {
  if (node.type === "statement") {
    const parts = (node.content ?? []).map((child) => `${child.type === "statementName" ? "name" : child.type}:${textOf(child)}`);
    return `statement(${parts.join(", ")})`;
  }
  return `${node.type}:${textOf(node)}`;
}

function outline(doc: Doc): string[] {
  return (doc.content ?? []).map((node, index) => `${index} ${labelOf(node)}`);
}

function headingInsideStatement(node: Doc, inside = false): boolean {
  if (inside && node.type === "heading") return true;
  const deeper = inside || node.type === "statement";
  return (node.content ?? []).some((child) => headingInsideStatement(child, deeper));
}

async function chooseSlash(page: Page, label: string) {
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByPlaceholder("Search").fill(label);
  await expect(page.getByRole("menuitem", { name: label, exact: true })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

async function insertTheorem(page: Page) {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("\\");
  await chooseSlash(page, "Theorem");
  await expect(page.locator("[data-statement-name]")).toBeVisible();
  await expect.poll(() => caretPlace(page)).toBe("name");
}

async function dragBar(page: Page, depth: string, target: Locator, position: { x: number; y: number }) {
  const bar = page.locator(`[data-testid='block-bar'][data-bar-depth='${depth}']`);
  await expect(bar).toHaveCount(1);
  const before = outline(await readDoc(page));
  try {
    await bar.dragTo(target, { targetPosition: position, timeout: 8000 });
  } catch (error) {
    const after = outline(await readDoc(page));
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Drag failed. before ${before.join(" | ")} after ${after.join(" | ")}. ${message}`);
  }
  return { before, after: outline(await readDoc(page)) };
}

/** The history groups keystrokes that arrive within one beat. A leaving has to stand alone, so one undo restores it. */
async function separateHistory(page: Page) {
  await page.waitForTimeout(650);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#/editor");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
});

test("a theorem from the slash menu keeps kind and id and an empty name", async ({ page }) => {
  await insertTheorem(page);
  await expect(page.locator("[data-statement-name][data-empty]")).toBeVisible();
  await expect(page.getByTestId("statement-head")).toBeVisible();
  const head = (await page.getByTestId("statement-head").innerText()).trim();
  expect(head).toContain("Theorem");

  const doc = await readDoc(page);
  const statement = statementOf(doc);
  expect(Object.keys(statement.attrs ?? {}).sort()).toEqual(["id", "kind"]);
  expect(statement.attrs?.kind).toBe("theorem");
  expect(statement.attrs?.id).toEqual(expect.any(String));
  expect(String(statement.attrs?.id)).not.toBe("");
  expect(statement.attrs).not.toHaveProperty("name");
  expect(statement.content?.[0]?.type).toBe("statementName");
  expect(textOf(statement.content?.[0])).toBe("");
  expect(statement.content?.[1]?.type).toBe("paragraph");
  expect(JSON.stringify(doc)).not.toContain("statement-head");
  expect(JSON.stringify(doc)).not.toContain(head);
  expect(JSON.stringify(doc)).not.toContain('"name":');
});

test("a statement name takes an inline formula and refuses a block formula", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.type("Cauchy");
  await page.keyboard.press("Shift+Meta+e");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  expect(JSON.stringify(await readDoc(page))).not.toContain("blockMath");
  expect(JSON.stringify(await readDoc(page))).not.toContain("inlineMath");

  await page.keyboard.press("Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.type("a");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  await expect.poll(() => caretPlace(page)).toBe("name");

  const named = statementOf(await readDoc(page));
  expect(named.attrs).not.toHaveProperty("name");
  const name = named.content?.[0];
  expect(name?.type).toBe("statementName");
  expect(textOf(name)).toContain("Cauchy");
  expect(JSON.stringify(name)).toContain('"type":"inlineMath"');
  expect(JSON.stringify(name)).toContain('"latex":"a"');
  expect(JSON.stringify(named.content?.slice(1) ?? [])).not.toContain("inlineMath");
  expect(JSON.stringify(named)).not.toContain("blockMath");

  await page.keyboard.type("\\");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Inline math" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Block math" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Quotation" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Theorem" })).toHaveCount(0);
});

test("Enter in an empty name moves into the body", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  const statement = statementOf(await readDoc(page));
  expect(textOf(statement.content?.[0])).toBe("");
  expect(statement.content?.[0]?.type).toBe("statementName");
  expect(statement.content?.[1]?.type).toBe("paragraph");
  expect(statementsOf(await readDoc(page))).toHaveLength(1);
});

test("the statement body offers block math and does not hold a heading", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  await page.keyboard.type("\\");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Block math" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Itemize" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Quotation" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Theorem" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Proof" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("# Heading");

  await expect(page.locator("[data-statement] :is(h1, h2, h3, h4, h5, h6)")).toHaveCount(0);
  const doc = await readDoc(page);
  expect(headingInsideStatement(doc)).toBe(false);
  expect(statementsOf(doc)).toHaveLength(1);
});

test("Enter splits a paragraph inside a statement", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Alpha");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Beta");

  const statement = statementOf(await readDoc(page));
  const paragraphs = (statement.content ?? []).filter((node) => node.type === "paragraph");
  expect(paragraphs.map((node) => textOf(node))).toEqual(["Alpha", "Beta"]);
  await expect(page.locator("[data-statement] > p")).toHaveCount(2);

  // The lab page has no live reading, so the indent is asserted only where that attribute is present.
  if ((await page.locator("[data-live-reading]").count()) > 0) {
    const first = await page.locator("[data-statement] > p").nth(0).evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent));
    const second = await page.locator("[data-statement] > p").nth(1).evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent));
    expect(second).toBeGreaterThan(first);
  }
});

test("two Enters leave a statement and undo restores the leaving", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Alpha");
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  const opened = statementOf(await readDoc(page));
  expect((opened.content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node))).toEqual(["Alpha", ""]);

  await separateHistory(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("outside");
  const left = statementOf(await readDoc(page));
  expect((left.content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node))).toEqual(["Alpha"]);

  await page.keyboard.press("Meta+z");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  const restored = statementOf(await readDoc(page));
  expect((restored.content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node))).toEqual(["Alpha", ""]);
});

test("Enter in the only body block leaves the caret and keeps the block", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  await expect(page.locator("[data-statement] > p")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("outside");
  await expect(page.locator("[data-statement] > p")).toHaveCount(1);
  expect(statementsOf(await readDoc(page))).toHaveLength(1);
  expect((statementOf(await readDoc(page)).content ?? []).filter((node) => node.type === "paragraph")).toHaveLength(1);
});

test("Enter in an empty middle paragraph does not split the statement", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Before");
  await page.keyboard.press("Enter");
  await page.keyboard.type("X");
  await page.keyboard.press("Enter");
  await page.keyboard.type("End");
  await page.locator("[data-statement] > p").nth(1).click();
  await page.keyboard.press("Backspace");
  const opened = statementOf(await readDoc(page));
  const id = String(opened.attrs?.id);
  expect((opened.content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node))).toEqual([
    "Before",
    "",
    "End",
  ]);

  await expect.poll(() => paragraphText(page)).toBe("");
  await page.keyboard.press("Enter");
  const doc = await readDoc(page);
  expect(statementsOf(doc).map((node) => String(node.attrs?.id))).toEqual([id]);
  const paragraphs = (statementOf(doc).content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node));
  expect(paragraphs[0]).toBe("Before");
  expect(paragraphs.at(-1)).toBe("End");
  expect(paragraphs).toHaveLength(4);
});

test("a following empty paragraph is reused when a statement is left", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Lead");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Alpha");
  await page.keyboard.press("Enter");
  await separateHistory(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("outside");
  expect(outline(await readDoc(page))).toEqual(["0 statement(name:, paragraph:Lead, paragraph:Alpha)", "1 paragraph:"]);

  await editor(page).getByText("Alpha", { exact: true }).click();
  await page.keyboard.type("Z");
  expect((statementOf(await readDoc(page)).content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node))).toEqual([
    "Lead",
    "AlphaZ",
  ]);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  expect((statementOf(await readDoc(page)).content ?? []).filter((node) => node.type === "paragraph").map((node) => textOf(node))).toEqual([
    "Lead",
    "Alpha",
    "",
  ]);
  await separateHistory(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("outside");
  const doc = await readDoc(page);
  expect(outline(doc)).toEqual(["0 statement(name:, paragraph:Lead, paragraph:Alpha)", "1 paragraph:"]);
  expect((doc.content ?? []).filter((node) => node.type === "paragraph")).toHaveLength(1);
});

test("Enter after a block formula opens a paragraph, the next Enter leaves, and Backspace selects the formula", async ({ page }) => {
  await insertTheorem(page);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Lead");
  await page.keyboard.press("Shift+Meta+e");
  await expect(page.getByTestId("math-source")).toBeFocused();
  await page.keyboard.type("x");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("math-source")).toHaveCount(0);
  await expect(page.locator(".tiptap-mathematics-render.ProseMirror-selectednode")).toHaveCount(1);
  await page.keyboard.press("ArrowDown");

  const paragraph = page.locator("[data-statement] > .tiptap-mathematics-render[data-type='block-math'] + p");
  await expect(paragraph).toHaveCount(1);
  await expect(paragraph).not.toHaveAttribute("data-opens", "true");
  await expect.poll(() => caretPlace(page)).toBe("statement");

  await page.keyboard.press("Enter");
  await expect(paragraph).toHaveAttribute("data-opens", "true");
  await expect.poll(() => caretPlace(page)).toBe("statement");
  expect(JSON.stringify(await readDoc(page))).toContain('"opens":true');

  await separateHistory(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => caretPlace(page)).toBe("outside");
  await expect(page.locator("[data-statement] p[data-opens='true']")).toHaveCount(0);
  expect(JSON.stringify(statementOf(await readDoc(page)))).toContain('"type":"blockMath"');

  await page.keyboard.press("Meta+z");
  await expect(paragraph).toHaveAttribute("data-opens", "true");
  await expect.poll(() => caretPlace(page)).toBe("statement");

  await page.keyboard.press("Backspace");
  await expect(paragraph).not.toHaveAttribute("data-opens", "true");
  const closed = JSON.stringify(await readDoc(page));
  expect(closed).not.toContain('"opens":true');
  expect(closed).toContain('"type":"blockMath"');

  await page.keyboard.press("Backspace");
  await expect(page.locator("[data-statement] .tiptap-mathematics-render.ProseMirror-selectednode")).toHaveCount(1);
  expect(JSON.stringify(await readDoc(page))).toContain('"latex":"x"');
});

test("dragging the inner bar moves a block inside the statement", async ({ page }) => {
  await setDoc(
    page,
    statementDoc("drag-inner-1", [
      { type: "paragraph", content: [{ type: "text", text: "One" }] },
      { type: "paragraph", content: [{ type: "text", text: "Two" }] },
    ]),
  );
  const first = editor(page).locator("[data-statement] > p", { hasText: "One" });
  await first.hover();
  const statementBar = page.locator("[data-testid='block-bar'][data-bar-depth='1']");
  const blockBar = page.locator("[data-testid='block-bar'][data-bar-depth='2']");
  await expect(statementBar).toHaveCount(1);
  await expect(blockBar).toHaveCount(1);
  await expect(statementBar).toHaveAttribute("aria-label", "Move statement");
  await expect(blockBar).toHaveAttribute("aria-label", "Move block");

  const second = editor(page).locator("[data-statement] > p", { hasText: "Two" });
  const secondBox = await second.boundingBox();
  if (secondBox === null) throw new Error("The paragraph Two has no box.");
  const { before, after } = await dragBar(page, "2", second, {
    x: Math.max(secondBox.width / 2, 8),
    y: Math.max(secondBox.height - 2, 1),
  });
  expect(after, `before ${before.join(" | ")} after ${after.join(" | ")}`).toEqual([
    "0 paragraph:Above",
    "1 statement(name:Name, paragraph:Two, paragraph:One)",
    "2 paragraph:Below",
  ]);
});

test("dragging the statement bar moves the statement", async ({ page }) => {
  await setDoc(page, statementDoc("drag-statement-1", [{ type: "paragraph", content: [{ type: "text", text: "Inside" }] }]));
  await editor(page).locator("[data-statement] > p", { hasText: "Inside" }).hover();
  await expect(page.locator("[data-testid='block-bar'][data-bar-depth='1']")).toHaveAttribute("aria-label", "Move statement");
  const above = editor(page).getByText("Above", { exact: true });
  const { before, after } = await dragBar(page, "1", above, { x: 12, y: 2 });
  expect(after, `before ${before.join(" | ")} after ${after.join(" | ")}`).toEqual([
    "0 statement(name:Name, paragraph:Inside)",
    "1 paragraph:Above",
    "2 paragraph:Below",
  ]);
});

test("Alt-Shift moves a selected block, and Escape selects the statement and lets it go", async ({ page }) => {
  await setDoc(
    page,
    statementDoc("move-block-1", [
      { type: "paragraph", content: [{ type: "text", text: "One" }] },
      { type: "paragraph", content: [{ type: "text", text: "Two" }] },
    ]),
  );
  // A typed character puts the caret in the editor selection. A pointer click can leave that selection behind the DOM caret, and Escape then climbs from the old place.
  await editor(page).locator("[data-statement] > p").nth(1).click();
  await page.keyboard.type("Q");
  await page.keyboard.press("Backspace");
  await expect.poll(() => paragraphText(page)).toBe("Two");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-statement] > p.ProseMirror-selectednode")).toHaveText("Two");

  await page.keyboard.press("Alt+Shift+ArrowUp");
  const moved = statementOf(await readDoc(page));
  expect(moved.content?.[0]?.type).toBe("statementName");
  expect(textOf(moved.content?.[0])).toBe("Name");
  expect((moved.content ?? []).slice(1).map((node) => textOf(node))).toEqual(["Two", "One"]);
  await expect(page.locator("[data-statement] > p.ProseMirror-selectednode")).toHaveText("Two");

  await page.keyboard.press("Alt+Shift+ArrowUp");
  const stayed = statementOf(await readDoc(page));
  expect(stayed.content?.[0]?.type).toBe("statementName");
  expect((stayed.content ?? []).slice(1).map((node) => textOf(node))).toEqual(["Two", "One"]);

  await page.keyboard.press("Escape");
  await expect(page.locator("[data-statement].ProseMirror-selectednode")).toHaveCount(1);
  await expect(page.locator("[data-statement] > p.ProseMirror-selectednode")).toHaveCount(0);

  // The statement is a child of the document, so the next Escape lets it go.
  await page.keyboard.press("Escape");
  await expect(page.locator(".ProseMirror-selectednode")).toHaveCount(0);
  await expect(page.locator(".block-selected")).toHaveCount(0);
});

test("a blurred editor hides its block bar", async ({ page }) => {
  await setDoc(page, alphaBeta);
  await editor(page).locator("p").first().click();
  await expect(page.getByTestId("block-bar")).toBeVisible();
  await page.getByRole("heading", { name: "Editor" }).hover();
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
  await expect(page.getByTestId("block-bar")).toHaveCount(0);

  await editor(page).locator("p").first().click();
  await editor(page).locator("p").nth(1).hover();
  const focused = page.locator("[data-testid='block-bar'][data-tone='strong'] [data-ink]").first();
  const hovered = page.locator("[data-testid='block-bar'][data-tone='quiet'] [data-ink]").first();
  await expect(focused).toBeVisible();
  await expect(hovered).toBeVisible();
  const focusedColor = await focused.evaluate((element) => getComputedStyle(element).backgroundColor);
  const hoveredColor = await hovered.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(focusedColor).not.toBe(hoveredColor);
});

test("a click on the head edits aliases and Enter stores them", async ({ page }) => {
  await insertTheorem(page);
  await page.getByTestId("statement-head").click();
  const field = page.getByRole("textbox", { name: "Aliases" });
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  const caretInName = await page.evaluate(() => {
    const node = document.activeElement;
    return node instanceof Element && Boolean(node.closest("[data-statement-name]"));
  });
  expect(caretInName).toBe(false);

  await field.fill("Mean value");
  await field.press(",");
  await expect(page.getByRole("button", { name: "Remove Mean value" })).toBeVisible();
  await expect(field).toHaveValue("");
  await field.type("choice");
  await field.press("Enter");
  await expect(field).toHaveCount(0);
  await expect.poll(async () => statementOf(await readDoc(page)).attrs?.aliases).toEqual(["Mean value", "choice"]);

  await page.getByTestId("statement-head").click();
  await expect(page.getByRole("button", { name: "Remove Mean value" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove choice" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Aliases" })).toHaveValue("");
});

test("copy reference places a full reference on the clipboard", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await setDoc(page, statementDoc("copy-ref-1", [{ type: "paragraph", content: [{ type: "text", text: "Inside" }] }]));
  const head = page.getByTestId("statement-head");
  await expect(head).toBeVisible();
  const headText = (await head.evaluate((element) => element.textContent ?? "")).trim();
  const id = String(statementOf(await readDoc(page)).attrs?.id);

  await head.click();
  await page.getByRole("button", { name: "Copy reference" }).click();
  await expect(page.getByRole("textbox", { name: "Aliases" })).toHaveCount(0);

  const clip = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    let html = "";
    let plain = "";
    for (const item of items) {
      if (item.types.includes("text/html")) html = await (await item.getType("text/html")).text();
      if (item.types.includes("text/plain")) plain = await (await item.getType("text/plain")).text();
    }
    return { html, plain, types: items.flatMap((item) => item.types) };
  });
  expect(clip.plain).toBe(headText);
  expect(clip.html).toContain(`data-statement-ref="${id}"`);

  await editor(page).getByText("Below", { exact: true }).click();
  await page.evaluate((html) => {
    const view = document.querySelector(".ProseMirror");
    if (!(view instanceof HTMLElement)) throw new Error("The editor is missing.");
    view.focus();
    const data = new DataTransfer();
    data.setData("text/html", html);
    data.setData("text/plain", "reference");
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    view.dispatchEvent(event);
  }, clip.html);

  await expect.poll(async () => JSON.stringify(await readDoc(page))).toContain(`"target":"${id}"`);
  const refs = referencesOf(await readDoc(page));
  expect(refs).toHaveLength(1);
  expect(refs[0]?.attrs?.target).toBe(id);
  if (refs[0]?.attrs?.form !== undefined) expect(refs[0]?.attrs?.form).toBe("full");
});

test("a quotation and a list draw a bar for the block inside", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "blockquote",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "First" }] },
          { type: "paragraph", content: [{ type: "text", text: "Second" }] },
        ],
      },
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Alpha" }] }] },
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Line" }] },
              { type: "paragraph", content: [{ type: "text", text: "More" }] },
            ],
          },
        ],
      },
      { type: "paragraph" },
    ],
  });

  const second = editor(page).locator("blockquote p", { hasText: "Second" });
  await second.hover();
  const quoteOuter = page.locator("[data-testid='block-bar'][data-bar-depth='1']");
  const quoteInner = page.locator("[data-testid='block-bar'][data-bar-depth='2']");
  await expect(quoteOuter).toHaveCount(1);
  await expect(quoteInner).toHaveCount(1);
  await expect(quoteOuter).toHaveAttribute("aria-label", "Move block");
  await expect(quoteInner).toHaveAttribute("aria-label", "Move block");
  const quotePlace = await page.evaluate(() => {
    const ink1 = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-bar-depth='1'] [data-ink]");
    const ink2 = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-bar-depth='2'] [data-ink]");
    const block = [...document.querySelectorAll<HTMLElement>("blockquote p")].find((paragraph) =>
      paragraph.textContent?.includes("Second"),
    );
    if (ink1 === null || ink2 === null || block === null) return null;
    const box1 = ink1.getBoundingClientRect();
    const box2 = ink2.getBoundingClientRect();
    const blockBox = block.getBoundingClientRect();
    const column = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sp-1"));
    return {
      gap: box1.left - box2.right,
      step: column + (column - 2),
      height: Math.abs(box2.height - blockBox.height),
      top: Math.abs(box2.top - blockBox.top),
    };
  });
  if (quotePlace === null) throw new Error("The quotation bars have no box.");
  expect(Math.abs(quotePlace.gap - quotePlace.step)).toBeLessThan(1.5);
  expect(quotePlace.height).toBeLessThan(1.5);
  expect(quotePlace.top).toBeLessThan(1.5);

  const first = editor(page).locator("blockquote p", { hasText: "First" });
  const firstBox = await first.boundingBox();
  if (firstBox === null) throw new Error("The paragraph First has no box.");
  const movedQuote = await dragBar(page, "2", first, { x: 12, y: 2 });
  expect(movedQuote.after[0]).toContain("SecondFirst");

  const line = editor(page).locator("li p", { hasText: "Alpha" });
  await line.click();
  await expect(page.locator("[data-testid='block-bar'][data-bar-depth='1']")).toHaveCount(1);
  await expect(page.locator("[data-testid='block-bar'][data-bar-depth='2']")).toHaveCount(1);
  await expect(page.locator("[data-testid='block-bar'][data-bar-depth='3']")).toHaveCount(0);

  const more = editor(page).locator("li p", { hasText: "More" });
  await more.click();
  const item = page.locator("[data-testid='block-bar'][data-bar-depth='2']");
  const paragraph = page.locator("[data-testid='block-bar'][data-bar-depth='3']");
  await expect(item).toHaveCount(1);
  await expect(paragraph).toHaveCount(1);
  const listPlace = await page.evaluate(() => {
    const ink2 = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-bar-depth='2'] [data-ink]");
    const ink3 = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-bar-depth='3'] [data-ink]");
    const block = [...document.querySelectorAll<HTMLElement>("li p")].find((paragraph) => paragraph.textContent?.includes("More"));
    if (ink2 === null || ink3 === null || block === null) return null;
    const box2 = ink2.getBoundingClientRect();
    const box3 = ink3.getBoundingClientRect();
    const blockBox = block.getBoundingClientRect();
    const column = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sp-1"));
    return {
      gap: box2.left - box3.right,
      step: column + (column - 2),
      height: Math.abs(box3.height - blockBox.height),
    };
  });
  if (listPlace === null) throw new Error("The list bars have no box.");
  expect(Math.abs(listPlace.gap - listPlace.step)).toBeLessThan(1.5);
  expect(listPlace.height).toBeLessThan(1.5);
});
