import { expect, test, type Page } from "@playwright/test";

type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

const overview = "dxIbrVdSQrSLXqpl3vo-u";
const choice = "_lehy7A8RvBb9-VkIRXVr";

const comment = [
  "mk-tex:link lean=lean/MkTex/SetTheory/Theorems/Choice.lean",
  "",
  "The witness is a choice function on $\\mathcal{P}(X)$.",
  "- uniqueness is not claimed;",
  `- see [Overview](@statement-${overview});`,
  "- the article is [Kelley 1955](https://example.org/kelley).",
].join("\n");

const sample: Doc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      attrs: { comment: "A note on the paragraph, with $x \\in X$." },
      content: [{ type: "text", text: "Alpha" }],
    },
    {
      type: "statement",
      attrs: { comment, kind: "theorem", id: choice },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Axiom of Choice" }] },
        { type: "paragraph", content: [{ type: "text", text: "Body" }] },
      ],
    },
    {
      type: "statement",
      attrs: { kind: "lemma", id: overview },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Overview" }] },
        { type: "paragraph" },
      ],
    },
    { type: "paragraph", content: [{ type: "text", text: "Below" }] },
  ],
};

declare global {
  interface Window {
    __demo?: {
      getDoc: () => Doc;
      setDoc: (doc: Doc) => void;
      statementOpens: () => { id: string; where: string }[];
    };
    __opened?: string[];
  }
}

async function setDoc(page: Page, doc: Doc) {
  await page.evaluate((value) => window.__demo?.setDoc(value), doc);
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toBe(JSON.stringify(doc));
  await expect(page.locator(".ProseMirror")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#/editor");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (url) => {
      window.__opened?.push(String(url));
      return null;
    };
  });
});

test("a stored comment shows its mark, and a click opens the drawing", async ({ page }) => {
  await setDoc(page, sample);
  const marks = page.getByTestId("comment-mark");
  await expect(marks).toHaveCount(2);
  await marks.first().click();
  await expect(page.getByTestId("comment-panel")).toHaveAttribute("data-mode", "reading");
  await expect(page.getByTestId("comment-reading").first()).toContainText("A note on the paragraph");
  await page.getByTestId("comment-reading").first().getByText("paragraph").click();
  await expect(page.getByTestId("comment-source")).toBeFocused();
});

test("Escape writes the source back, and one undo restores the comment", async ({ page }) => {
  await setDoc(page, sample);
  await page.getByTestId("comment-mark").first().click();
  await page.getByTestId("comment-reading").first().click();
  await page.keyboard.type(" More.");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("comment-panel")).toHaveAttribute("data-mode", "reading");
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toContain("More.");
  await page.locator(".ProseMirror").focus();
  await page.keyboard.press("Meta+z");
  await expect.poll(() => page.getByTestId("doc-json").textContent()).not.toContain("More.");
});

test("Comment in the slash menu opens the source, and Command-E inserts dollars", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Alpha" }] }],
  });
  await page.locator(".ProseMirror p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type("/");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByPlaceholder("Search").fill("Comment");
  await expect(page.getByRole("menuitem", { name: "Comment" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("comment-source")).toBeFocused();
  expect(await page.getByTestId("doc-json").textContent()).not.toContain('"text":"/"');
  await page.keyboard.press("Meta+e");
  await expect(page.getByTestId("comment-source")).toHaveValue("$$");
  await page.keyboard.type("x");
  await page.keyboard.press("Escape");
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toContain("$x$");
});

test("a statement link in a comment opens that statement, and an address is handed to the host", async ({ page }) => {
  await setDoc(page, sample);
  await page.getByTestId("comment-mark").nth(1).click();
  await expect(page.getByTestId("comment-panel")).toHaveAttribute("data-mode", "reading");
  await page.getByRole("button", { name: "Overview" }).click();
  await expect.poll(() => page.evaluate(() => window.__demo?.statementOpens().at(-1)?.id)).toBe(overview);
  await page.getByRole("button", { name: "Kelley 1955" }).click();
  await expect.poll(() => page.evaluate(() => window.__opened?.at(-1))).toBe("https://example.org/kelley");
});

test("Alt-Command-M opens the source of the block at the caret", async ({ page }) => {
  await setDoc(page, sample);
  await page.locator(".ProseMirror p").first().click();
  await page.keyboard.press("Alt+Meta+m");
  await expect(page.getByTestId("comment-source")).toBeFocused();
  await expect(page.getByTestId("comment-source")).toHaveValue("A note on the paragraph, with $x \\in X$.");
});
