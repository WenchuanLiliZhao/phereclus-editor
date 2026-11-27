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

function pageRefsOf(doc: Doc): Doc[] {
  const found: Doc[] = [];
  const walk = (node: Doc) => {
    if (node.type === "pageRef") found.push(node);
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return found;
}

async function pageOpens(page: Page): Promise<Open[]> {
  return page.evaluate(() => {
    return (window as unknown as { __demo?: { pageOpens(): Open[] } }).__demo?.pageOpens() ?? [];
  });
}

async function groupNames(page: Page): Promise<string[]> {
  return page.getByRole("group").evaluateAll((nodes) =>
    nodes.map((node) => {
      const id = node.getAttribute("aria-labelledby");
      return (id ? document.getElementById(id)?.textContent : "")?.trim() ?? "";
    }),
  );
}

async function openReferenceMenu(page: Page) {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("@");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/#/editor");
  await expect.poll(() =>
    page.evaluate(() => Boolean((window as unknown as { __demo?: unknown }).__demo)),
  ).toBe(true);
});

test("a pointer that rests on a reference previews the statement, and leaving closes it", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "statement",
        attrs: { kind: "theorem", id: "t1" },
        content: [
          { type: "statementName", content: [{ type: "text", text: "Cauchy" }] },
          { type: "paragraph", content: [{ type: "text", text: "Every bounded sequence has a convergent subsequence." }] },
        ],
      },
      { type: "paragraph", content: [{ type: "text", text: "See " }, { type: "statementRef", attrs: { target: "t1", form: "full" } }, { type: "text", text: "." }] },
      { type: "paragraph", content: [{ type: "statementRef", attrs: { target: "gone", form: "full" } }] },
    ],
  });
  const preview = page.getByTestId("reference-preview");
  await page.locator("[data-statement-ref='t1']").hover();
  await page.waitForTimeout(200);
  await expect(preview).toHaveCount(0);
  await expect(preview).toBeVisible();
  await expect(preview.locator("[data-statement]")).toHaveCount(1);
  await expect(preview).toContainText("Theorem 1");
  await expect(preview).toContainText("Every bounded sequence has a convergent subsequence.");
  await expect(preview.locator(".ProseMirror")).toHaveAttribute("contenteditable", "false");
  await preview.hover();
  await page.waitForTimeout(400);
  await expect(preview).toBeVisible();
  await page.getByRole("heading", { name: "Editor" }).hover();
  await expect(preview).toHaveCount(0);
  await page.locator("[data-statement-ref='gone']").hover();
  await page.waitForTimeout(800);
  await expect(preview).toHaveCount(0);
  await page.locator("[data-statement-ref='t1']").hover();
  await expect(preview).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
});

test("an unnamed statement shows the name prompt only in an editor that has focus", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "statement",
        attrs: { kind: "definition", id: "d1" },
        content: [{ type: "statementName" }, { type: "paragraph", content: [{ type: "text", text: "A relation." }] }],
      },
      { type: "paragraph", content: [{ type: "statementRef", attrs: { target: "d1", form: "full" } }] },
    ],
  });
  const marks = (scope: string) =>
    page.evaluate((selector) => {
      const name = document.querySelector(`${selector} [data-statement-name]`);
      const head = name?.querySelector("[data-testid='statement-head']");
      if (!name || !head) return null;
      return { name: getComputedStyle(name, "::after").content, head: getComputedStyle(head, "::after").content };
    }, scope);
  const reading = editor(page).locator(".ProseMirror").first();
  await reading.evaluate((root) => {
    const editor = (root as HTMLElement & { editor?: { commands: { focus(): void; setTextSelection(pos: number): void } } }).editor;
    editor?.commands.focus();
    editor?.commands.setTextSelection(2);
  });
  await expect.poll(() => marks("[data-testid='tiptap-editor']")).toEqual({ name: '"(Name)."', head: "none" });
  await reading.blur();
  await expect.poll(() => marks("[data-testid='tiptap-editor']")).toEqual({ name: "none", head: '"."' });

  await page.locator("[data-statement-ref='d1']").hover();
  await expect(page.getByTestId("reference-preview")).toBeVisible();
  await expect.poll(() => marks("[data-testid='reference-preview']")).toEqual({ name: "none", head: '"."' });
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
  const ink = await page.evaluate(() => {
    const live = document.querySelector("[data-statement-ref='t1']");
    const gone = document.querySelector("[data-statement-ref='gone']");
    if (!(live instanceof HTMLElement) || !(gone instanceof HTMLElement)) return null;
    const probe = document.createElement("span");
    probe.style.color = "var(--blue)";
    document.body.append(probe);
    const blue = getComputedStyle(probe).color;
    const negative = document.createElement("span");
    negative.style.color = "var(--color-text-negative)";
    document.body.append(negative);
    const faded = getComputedStyle(negative).color;
    const read = {
      live: getComputedStyle(live).color,
      cursor: getComputedStyle(live).cursor,
      missing: getComputedStyle(gone).color,
      missingCursor: getComputedStyle(gone).cursor,
      blue,
      faded,
    };
    probe.remove();
    negative.remove();
    return read;
  });
  expect(ink).toEqual({
    live: ink?.blue,
    cursor: "pointer",
    missing: ink?.faded,
    missingCursor: "text",
    blue: ink?.blue,
    faded: ink?.faded,
  });
});

test("inherit takes the color of the surrounding text", async ({ page }) => {
  await setDoc(page, pageDoc);
  const read = await page.evaluate(() => {
    const live = document.querySelector("[data-statement-ref='t1']");
    const gone = document.querySelector("[data-statement-ref='gone']");
    const editor = document.querySelector(".ProseMirror");
    const paragraph = live?.parentElement;
    if (
      !(live instanceof HTMLElement) ||
      !(gone instanceof HTMLElement) ||
      !(editor instanceof HTMLElement) ||
      !(paragraph instanceof HTMLElement)
    ) {
      return null;
    }
    editor.dataset.referenceInk = "inherit";
    const negative = document.createElement("span");
    negative.style.color = "var(--color-text-negative)";
    document.body.append(negative);
    const faded = getComputedStyle(negative).color;
    negative.remove();
    return {
      live: getComputedStyle(live).color,
      text: getComputedStyle(paragraph).color,
      missing: getComputedStyle(gone).color,
      faded,
    };
  });
  expect(read).not.toBeNull();
  expect(read?.live).toBe(read?.text);
  expect(read?.missing).toBe(read?.faded);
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

test("the lit row of the reference menu is previewed beside the menu", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "statement",
        attrs: { kind: "theorem", id: "t1", aliases: ["bw"] },
        content: [
          { type: "statementName", content: [{ type: "text", text: "Bolzano" }] },
          { type: "paragraph", content: [{ type: "text", text: "Every bounded sequence has a convergent subsequence." }] },
        ],
      },
      { type: "paragraph" },
    ],
  });
  await editor(page).locator("p").last().click();
  await page.keyboard.type("@");
  const search = page.getByPlaceholder("Search");
  await expect(search).toBeFocused();
  const preview = page.getByTestId("reference-menu-preview");
  await expect(preview).toHaveCount(0);

  await search.fill("bolzano");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Theorem 1");
  await expect(preview).toContainText("Every bounded sequence has a convergent subsequence.");
  const sides = await page.evaluate(() => {
    const menu = document.querySelector("[role='menu']")?.getBoundingClientRect();
    const beside = document.querySelector("[data-testid='reference-menu-preview']")?.getBoundingClientRect();
    return menu && beside ? { apart: beside.left >= menu.right || beside.right <= menu.left } : null;
  });
  expect(sides).toEqual({ apart: true });

  await search.fill("abroad");
  await expect(page.getByRole("menuitem", { name: /Theorem 9\.9/ })).toBeVisible();
  await expect(preview).toHaveCount(0);

  await search.fill("bolzano");
  await expect(preview).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(preview).toHaveCount(0);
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

test("a typed mark opens its menu anywhere in a block, and a caret moved after a mark does not", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "environment",
        attrs: { kind: "proof" },
        content: [
          { type: "environmentHead" },
          {
            type: "paragraph",
            content: [{ type: "text", text: "We claim and\\or more" }, { type: "qed", attrs: { kind: "end" } }],
          },
        ],
      },
      { type: "paragraph" },
    ],
  });
  const search = page.getByPlaceholder("Search");
  const proof = editor(page).locator("[data-environment] p");

  await proof.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" @");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.type(" \\");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");

  const caretAfter = (needle: string) =>
    editor(page)
      .locator(".ProseMirror")
      .evaluate((root, text) => {
        type Node = { isText: boolean; text?: string };
        const live = (root as HTMLElement & {
          editor?: {
            state: { doc: { descendants(visit: (node: Node, pos: number) => void): void } };
            commands: { setTextSelection(pos: number): void };
          };
        }).editor;
        let found = -1;
        live?.state.doc.descendants((node, pos) => {
          const at = node.isText ? (node.text ?? "").indexOf(text) : -1;
          if (found < 0 && at >= 0) found = pos + at + text.length;
        });
        live?.commands.setTextSelection(found);
      }, needle);

  await caretAfter("We claim");
  await page.keyboard.type(" @");
  await expect(search).toBeFocused();
  await search.fill("abroad");
  await page.getByRole("menuitem", { name: /Theorem 9\.9/ }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  const chosen = JSON.stringify(await readDoc(page));
  expect(chosen).toContain('"text":"We claim "');
  expect(chosen).toContain('"text":" and\\\\or more"');
  expect(chosen).toContain("statementRef");
  expect(chosen).toContain('"type":"qed"');

  await caretAfter("and\\");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(editor(page).locator(".ProseMirror")).toBeFocused();
});

test("Reference in the slash menu opens the reference menu and Escape leaves neither slash nor reference", async ({
  page,
}) => {
  await setDoc(page, emptyParagraph);
  await editor(page).locator("p").first().click();
  await page.keyboard.type("\\");
  await expect(page.getByPlaceholder("Search")).toBeFocused();
  await page.getByPlaceholder("Search").fill("ref");
  await expect(page.getByRole("menuitem", { name: "Reference", exact: true })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: /Theorem 9\.9/ })).toBeVisible();
  expect(JSON.stringify(await readDoc(page))).not.toContain('"text":"\\\\"');
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  const closed = JSON.stringify(await readDoc(page));
  expect(closed).not.toContain('"text":"\\\\"');
  expect(closed).not.toContain("statementRef");
});

test("an at sign lists pages after statements", async ({ page }) => {
  await openReferenceMenu(page);
  const names = await groupNames(page);
  const statements = names.indexOf("Statements");
  const pages = names.indexOf("Pages");
  expect(statements).toBeGreaterThanOrEqual(0);
  expect(pages).toBe(statements + 1);
  const rows = page.getByRole("group", { name: "Pages" }).getByRole("menuitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAccessibleName("Chapter 2 Curves");
  await expect(rows.nth(1)).toHaveAccessibleName("Preface");
});

test("a search for a page omits the empty statements row", async ({ page }) => {
  await openReferenceMenu(page);
  await page.getByPlaceholder("Search").fill("chapter");
  await expect(page.getByRole("menuitem", { name: "Chapter 2 Curves", exact: true })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "No statements", exact: true })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Statements" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Preface", exact: true })).toHaveCount(0);
});

test("choosing a numbered page inserts a full reference", async ({ page }) => {
  await openReferenceMenu(page);
  await page.getByRole("menuitem", { name: "Chapter 2 Curves", exact: true }).click();
  await expect(page.locator("[data-page-ref='lab-chapter'][data-form='full']")).toHaveText("Chapter 2");
  await expect
    .poll(async () => pageRefsOf(await readDoc(page)).map((node) => ({ type: node.type, attrs: node.attrs })))
    .toEqual([{ type: "pageRef", attrs: { target: "lab-chapter", form: "full" } }]);
  expect(JSON.stringify(await readDoc(page))).not.toContain('"text":"@"');
});

test("choosing a page with no number draws its title", async ({ page }) => {
  await openReferenceMenu(page);
  await page.getByRole("menuitem", { name: "Preface", exact: true }).click();
  const drawn = page.locator("[data-page-ref='lab-preface'][data-form='full']");
  await expect(drawn).toHaveText("Preface");
  await expect(drawn).not.toHaveAttribute("data-missing", "");
  await expect
    .poll(async () => pageRefsOf(await readDoc(page)).map((node) => node.attrs))
    .toEqual([{ target: "lab-preface", form: "full" }]);
});

test("a click on a page records the current tab and a command-click records a new tab", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "pageRef", attrs: { target: "lab-chapter", form: "full" } },
          { type: "pageRef", attrs: { target: "lab-chapter", form: "name" } },
        ],
      },
    ],
  });
  await expect(page.locator("[data-page-ref='lab-chapter'][data-form='full']")).toHaveText("Chapter 2");
  await page.locator("[data-page-ref='lab-chapter'][data-form='full']").click();
  await expect.poll(() => pageOpens(page)).toEqual([{ id: "lab-chapter", where: "current" }]);
  await page.locator("[data-page-ref='lab-chapter'][data-form='name']").click({ modifiers: ["Meta"] });
  await expect.poll(() => pageOpens(page)).toEqual([
    { id: "lab-chapter", where: "current" },
    { id: "lab-chapter", where: "new-tab" },
  ]);
});

test("Enter on a page reference opens its forms", async ({ page }) => {
  await setDoc(page, {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "pageRef", attrs: { target: "lab-chapter", form: "full" } }],
      },
    ],
  });
  const drawn = page.locator("[data-page-ref='lab-chapter'][data-form='full']");
  await expect(drawn).toHaveText("Chapter 2");
  await drawn.click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        return (window as unknown as { __demo?: { selection(): string } }).__demo?.selection() ?? "";
      }),
    )
    .toBe("pageRef:lab-chapter");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio")).toHaveCount(3);
  await expect(page.getByRole("menuitemradio", { name: "Chapter 2", exact: true })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("menuitemradio", { name: "2", exact: true })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("menuitemradio", { name: "Curves", exact: true })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("menuitemradio", { name: "2", exact: true }).click();
  await expect(page.locator("[data-page-ref='lab-chapter'][data-form='number']")).toHaveText("2");
  await expect.poll(async () => pageRefsOf(await readDoc(page))[0]?.attrs?.form).toBe("number");
});
