import { expect, test, type Page } from "@playwright/test";

type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

type Open = { id: string; where: "current" | "new-tab" };

const emptyParagraph: Doc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const pageDoc: Doc = {
  type: "doc",
  content: [
    {
      type: "statement",
      attrs: { kind: "theorem", id: "t1" },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Cauchy" }] },
        { type: "paragraph" },
      ],
    },
    {
      type: "paragraph",
      content: [
        { type: "statementRef", attrs: { target: "t1", form: "full" } },
        { type: "statementRef", attrs: { target: "t1", form: "number" } },
        { type: "statementRef", attrs: { target: "t1", form: "name" } },
        { type: "statementRef", attrs: { target: "gone", form: "full" } },
        { type: "statementRef", attrs: { target: "lab-foreign", form: "full" } },
        { type: "statementRef", attrs: { target: "lab-foreign", form: "name" } },
      ],
    },
  ],
};

async function setDoc(page: Page, doc: Doc) {
  await page.evaluate((value) => {
    (window as unknown as { __demo?: { setDoc(doc: Doc): void } }).__demo?.setDoc(value);
  }, doc);
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toBe(JSON.stringify(doc));
  await expect(page.locator(".ProseMirror")).toBeVisible();
}

function editor(page: Page) {
  return page.getByTestId("tiptap-editor");
}

async function readDoc(page: Page): Promise<Doc> {
  const doc = await page.evaluate(() => {
    return (window as unknown as { __demo?: { getDoc(): Doc } }).__demo?.getDoc() ?? null;
  });
  if (doc === null) throw new Error("The lab document is missing.");
  return doc;
}

async function opens(page: Page): Promise<Open[]> {
  return page.evaluate(() => {
    return (
      (window as unknown as { __demo?: { statementOpens(): Open[] } }).__demo?.statementOpens() ?? []
    );
  });
}

function refsOf(doc: Doc): Doc[] {
  const found: Doc[] = [];
  const walk = (node: Doc) => {
    if (node.type === "statementRef") found.push(node);
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return found;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#/editor");
  await expect.poll(() =>
    page.evaluate(() => Boolean((window as unknown as { __demo?: unknown }).__demo)),
  ).toBe(true);
});

test("the three forms and a missing target are drawn from the lab index", async ({ page }) => {
  await setDoc(page, pageDoc);
  await expect(page.locator("[data-statement-ref='t1'][data-form='full']")).toHaveText("Theorem 1");
  await expect(page.locator("[data-statement-ref='t1'][data-form='number']")).toHaveText("1");
  await expect(page.locator("[data-statement-ref='t1'][data-form='name']")).toHaveText("Cauchy");
  await expect(page.locator("[data-statement-ref='gone']")).toHaveText("??");
  await expect(page.locator("[data-statement-ref='gone']")).toHaveAttribute("data-missing", "");
  await expect(page.locator("[data-statement-ref='lab-foreign'][data-form='full']")).toHaveText("Theorem 9.9");
  await expect(page.locator("[data-statement-ref='lab-foreign'][data-form='name']")).toHaveText("Foreign");
});

test("Enter opens the form menu and one undo restores the form", async ({ page }) => {
  await setDoc(page, pageDoc);
  await page.locator("[data-statement-ref='t1'][data-form='full']").click();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio")).toHaveCount(3);
  await expect(page.getByRole("menuitemradio", { name: "Theorem 1", exact: true })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("menuitemradio", { name: "1", exact: true })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("menuitemradio", { name: "Cauchy", exact: true })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("menuitemradio", { name: "1", exact: true }).click();
  await expect.poll(async () => refsOf(await readDoc(page))[0]?.attrs?.form).toBe("number");
  await page.locator(".ProseMirror").focus();
  await page.keyboard.press("Meta+z");
  await expect.poll(async () => refsOf(await readDoc(page))[0]?.attrs?.form).toBe("full");
});

test("a click records the current tab and a command-click records a new tab", async ({ page }) => {
  await setDoc(page, pageDoc);
  await page.locator("[data-statement-ref='lab-foreign'][data-form='full']").click();
  await expect.poll(() => opens(page)).toEqual([{ id: "lab-foreign", where: "current" }]);
  await page.locator("[data-statement-ref='lab-foreign'][data-form='name']").click({ modifiers: ["Meta"] });
  await expect.poll(() => opens(page)).toEqual([
    { id: "lab-foreign", where: "current" },
    { id: "lab-foreign", where: "new-tab" },
  ]);
});

test("reveal selects the statement and an absent id does not", async ({ page }) => {
  await setDoc(page, pageDoc);
  await page.evaluate(() => {
    (window as unknown as { __demo?: { reveal(id: string): void } }).__demo?.reveal("gone");
  });
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  expect(
    await page.evaluate(() => {
      return (window as unknown as { __demo?: { statementRevealed(): boolean } }).__demo?.statementRevealed() ?? true;
    }),
  ).toBe(false);

  await page.evaluate(() => {
    (window as unknown as { __demo?: { reveal(id: string): void } }).__demo?.reveal("t1");
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        return (window as unknown as { __demo?: { statementRevealed(): boolean } }).__demo?.statementRevealed() ?? false;
      }),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() => {
        return (window as unknown as { __demo?: { selection(): string } }).__demo?.selection() ?? "";
      }),
    )
    .toBe("statement:t1");
  await expect(page.locator(".ProseMirror-selectednode[data-statement-id='t1']")).toBeVisible();
});

test("an at sign at the start of a paragraph opens the reference menu", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("@");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByPlaceholder("Search")).toBeFocused();
});

test("an at sign after a letter does not open the reference menu", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("a@");
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toContain('"text":"a@"');
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("a query finds a statement by its alias and inserts a full reference", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("@");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.getByPlaceholder("Search").fill("abroad");
  await page.getByRole("menuitem", { name: /Theorem 9\.9/ }).click();
  await expect.poll(async () => refsOf(await readDoc(page)).map((node) => node.attrs)).toEqual([
    { target: "lab-foreign", form: "full" },
  ]);
  expect(JSON.stringify(await readDoc(page))).not.toContain("@");
});

test("a search that matches nothing shows No statements", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("@");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.getByPlaceholder("Search").fill("zzzz-no-match");
  const row = page.getByRole("menuitem", { name: "No statements", exact: true });
  await expect(row).toBeVisible();
  await expect(row).toBeDisabled();
});

test("Escape closes the reference menu and leaves the at sign", async ({ page }) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("@");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(JSON.stringify(await readDoc(page))).toContain('"text":"@"');
});

test("Reference in the slash menu opens the reference menu and Escape leaves neither slash nor reference", async ({
  page,
}) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("/");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.getByPlaceholder("Search").fill("ref");
  await expect(page.getByRole("menuitem", { name: "Reference", exact: true })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: /Theorem 9\.9/ })).toBeVisible();
  expect(JSON.stringify(await readDoc(page))).not.toContain('"text":"/"');
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  const closed = JSON.stringify(await readDoc(page));
  expect(closed).not.toContain('"text":"/"');
  expect(closed).not.toContain("statementRef");
});
