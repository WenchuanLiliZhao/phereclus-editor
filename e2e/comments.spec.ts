import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

const overview = "dxIbrVdSQrSLXqpl3vo-u";
const choice = "_lehy7A8RvBb9-VkIRXVr";

const linked = [
  `See [Overview](@statement-${overview}).`,
  "The article is [Kelley 1955](https://example.org/kelley).",
].join("\n");

const long = [
  "One line of the note wraps in the column because the column is narrow and this sentence keeps going well past a single line.",
  "",
  "A second paragraph continues the comment so the drawing is taller than five lines of the note once it is chosen.",
  "",
  "A third paragraph is here so the clamp has more than a list and a formula to hide from the side.",
  "",
  "- alpha is the first item of the list;",
  "- beta is the second item of the list;",
  "- gamma is the third item of the list.",
  "",
  "$$",
  "\\int_a^b f(x)\\,dx",
  "$$",
].join("\n");

function paragraph(text: string, comments?: string[]): Doc {
  return {
    type: "paragraph",
    attrs: comments ? { comments } : undefined,
    content: [{ type: "text", text }],
  };
}

const beside: Doc = {
  type: "doc",
  content: [paragraph("Alpha", ["Beside the line."]), paragraph("Beta")],
};

const tall: Doc = {
  type: "doc",
  content: [paragraph("Alpha", ["Short."]), paragraph("Beta", [long])],
};

const noted: Doc = {
  type: "doc",
  content: [paragraph("Alpha", ["A note on the paragraph."])],
};

const linkedDoc: Doc = {
  type: "doc",
  content: [
    paragraph("Alpha", [linked]),
    {
      type: "statement",
      attrs: { kind: "lemma", id: overview },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Overview" }] },
        { type: "paragraph" },
      ],
    },
  ],
};

const choiceDoc: Doc = {
  type: "doc",
  content: [
    {
      type: "statement",
      attrs: { kind: "theorem", id: choice, comments: ["The witness is a choice function."] },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Axiom of Choice" }] },
        { type: "paragraph", content: [{ type: "text", text: "Body" }] },
      ],
    },
  ],
};

const crowdedPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../fixtures/workspace/styleN0tebook0ddddddd/crowdedPage000fffffff/body.json",
);
const crowded = JSON.parse(readFileSync(crowdedPath, "utf8")).doc as Doc;

function commentCount(node: Doc): number {
  const comments = node.attrs?.comments;
  const own = Array.isArray(comments) ? comments.length : 0;
  return own + (node.content ?? []).reduce((sum, child) => sum + commentCount(child), 0);
}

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

async function boot(page: Page) {
  await page.goto("/#/editor");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (url) => {
      window.__opened?.push(String(url));
      return null;
    };
  });
}

async function settle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = "";
        let stable = 0;
        let frames = 0;
        const tick = () => {
          const next = [...document.querySelectorAll("[data-testid='comment-note']")]
            .map((note) => {
              const box = note.getBoundingClientRect();
              return `${Math.round(box.top)}:${Math.round(box.height)}`;
            })
            .join("|");
          stable = next === last && next !== "" ? stable + 1 : 0;
          last = next;
          frames += 1;
          if (stable >= 12 || frames > 240) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}

async function show(page: Page, doc: Doc, notes: number) {
  await page.evaluate((value) => window.__demo?.setDoc(value), doc);
  await expect(page.locator(".ProseMirror")).toBeVisible();
  await expect(page.getByTestId("comment-note")).toHaveCount(notes);
  await settle(page);
}

async function docText(page: Page) {
  return page.getByTestId("doc-json").textContent();
}

test.describe("comments in the column", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });
  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  test("a note stands beside its block, level with the first line", async ({ page }) => {
    await show(page, beside, 1);
    const measures = await page.evaluate(() => {
      const used = (host: HTMLElement, name: string) => {
        const probe = document.createElement("div");
        probe.style.position = "absolute";
        probe.style.visibility = "hidden";
        probe.style.height = "0";
        probe.style.width = `var(${name})`;
        host.append(probe);
        const value = probe.getBoundingClientRect().width;
        probe.remove();
        return value;
      };
      const textTop = (element: HTMLElement) => {
        const style = getComputedStyle(element);
        const fontSize = Number.parseFloat(style.fontSize);
        const raw = Number.parseFloat(style.lineHeight);
        const lineHeight = Number.isFinite(raw) ? raw : fontSize * 1.2;
        const box = element.getBoundingClientRect();
        return box.top + (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.paddingTop) || 0) + (lineHeight - fontSize) / 2;
      };
      let frame = document.querySelector(".ProseMirror")?.parentElement ?? null;
      while (frame && getComputedStyle(frame).position !== "relative") frame = frame.parentElement;
      const note = document.querySelector<HTMLElement>("[data-testid='comment-note']");
      const paragraph = document.querySelector<HTMLElement>(".ProseMirror p");
      if (!frame || !note || !paragraph) return null;
      const noteStyle = getComputedStyle(note);
      return {
        articleWidth: used(frame, "--article-width"),
        articleGap: used(frame, "--article-gap"),
        columnWidth: note.getBoundingClientRect().width,
        fnSize: Number.parseFloat(noteStyle.fontSize),
        fnLine: Number.parseFloat(noteStyle.lineHeight) / Number.parseFloat(noteStyle.fontSize),
        fnPad: Number.parseFloat(noteStyle.paddingTop),
        sp2: used(frame, "--sp-2"),
        noteLeft: note.getBoundingClientRect().left,
        blockRight: paragraph.getBoundingClientRect().right,
        noteText: textTop(note),
        blockText: textTop(paragraph),
      };
    });
    if (!measures) throw new Error("The note or its block is missing.");
    writeFileSync("/tmp/comments-measures.json", JSON.stringify(measures, null, 2));
    expect(measures.noteLeft).toBeGreaterThan(measures.blockRight - 1);
    expect(Math.abs(measures.noteText - measures.blockText)).toBeLessThanOrEqual(1);
  });

  test("an unchosen note keeps five lines, and the chosen note is taller", async ({ page }) => {
    await show(page, tall, 2);
    const notes = page.getByTestId("comment-note");
    const short = notes.nth(0);
    const note = notes.nth(1);
    await expect(short.locator("[data-reading]")).not.toHaveAttribute("data-clipped");
    await expect(note.locator("[data-reading]")).toHaveAttribute("data-clipped", "true");
    const idle = await note.evaluate((element) => {
      const style = getComputedStyle(element);
      const line = Number.parseFloat(style.lineHeight);
      const pad = Number.parseFloat(style.paddingTop);
      return { height: element.getBoundingClientRect().height, limit: 5 * line + 2 * pad + 1 };
    });
    expect(idle.height).toBeLessThanOrEqual(idle.limit);
    await note.click();
    await expect(note).toHaveAttribute("data-state", "chosen");
    await settle(page);
    await expect(note.locator("[data-reading]")).not.toHaveAttribute("data-clipped");
    const chosen = await note.evaluate((element) => element.getBoundingClientRect().height);
    expect(chosen).toBeGreaterThan(idle.height);
  });

  test("choosing a note draws its bar, and Escape releases the choice", async ({ page }) => {
    await show(page, noted, 1);
    const note = page.getByTestId("comment-note");
    await note.click();
    await expect(note).toHaveAttribute("data-state", "chosen");
    const bar = page.locator("[data-commented='true']");
    await expect(bar).toHaveAttribute("data-tone", "commented");
    await page.keyboard.press("Escape");
    await expect(note).toHaveAttribute("data-state", "idle");
    await expect(page.locator("[data-commented='true']")).toHaveCount(0);
  });

  test("Escape writes the source, and one undo restores the comment", async ({ page }) => {
    await show(page, noted, 1);
    const note = page.getByTestId("comment-note");
    await note.click();
    const before = await note.evaluate((element) => {
      const line = element.querySelector(".reading > *");
      const target = line instanceof HTMLElement ? line : element;
      const style = getComputedStyle(target);
      const fontSize = Number.parseFloat(style.fontSize);
      const raw = Number.parseFloat(style.lineHeight);
      const lineHeight = Number.isFinite(raw) ? raw : fontSize * 1.2;
      const box = target.getBoundingClientRect();
      const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
      const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
      const padTop = Number.parseFloat(style.paddingTop) || 0;
      const padLeft = Number.parseFloat(style.paddingLeft) || 0;
      return {
        top: box.top + borderTop + padTop + (lineHeight - fontSize) / 2,
        left: box.left + borderLeft + padLeft,
      };
    });
    await note.click();
    const source = page.getByTestId("comment-source");
    await expect(source).toBeFocused();
    const after = await source.evaluate((element) => {
      const style = getComputedStyle(element);
      const fontSize = Number.parseFloat(style.fontSize);
      const raw = Number.parseFloat(style.lineHeight);
      const lineHeight = Number.isFinite(raw) ? raw : fontSize * 1.2;
      const box = element.getBoundingClientRect();
      const borderTop = Number.parseFloat(style.borderTopWidth) || 0;
      const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
      const padTop = Number.parseFloat(style.paddingTop) || 0;
      const padLeft = Number.parseFloat(style.paddingLeft) || 0;
      return {
        top: box.top + borderTop + padTop + (lineHeight - fontSize) / 2,
        left: box.left + borderLeft + padLeft,
      };
    });
    writeFileSync("/tmp/comments-source-align.json", JSON.stringify({ before, after }, null, 2));
    expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.left - before.left)).toBeLessThanOrEqual(1);
    const fieldHeight = await source.evaluate((element) => element.getBoundingClientRect().height);
    expect(fieldHeight).toBeLessThan(48);
    await page.keyboard.type(" More.");
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.screenshot({ path: "/tmp/comments-source.png", fullPage: true });
    await page.keyboard.press("Escape");
    await expect.poll(() => docText(page)).toContain("More.");
    await page.locator(".ProseMirror").focus();
    await page.keyboard.press("Meta+z");
    await expect.poll(() => docText(page)).not.toContain("More.");
  });

  test("Add Comment opens a draft, and Escape stores it", async ({ page }) => {
    await show(page, noted, 1);
    await page.locator(".ProseMirror p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.type("\\");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByPlaceholder("Search").fill("Add Comment");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const source = page.getByTestId("comment-source");
    await expect(source).toBeFocused();
    await expect(source).toHaveValue("");
    await page.keyboard.type("Second.");
    await page.keyboard.press("Escape");
    await expect.poll(() => docText(page)).toContain("Second.");
    await expect.poll(() => docText(page)).toContain("A note on the paragraph.");
    expect(await docText(page)).not.toContain('"text":"\\\\"');
  });

  test("Alt-Command-M adds a comment", async ({ page }) => {
    await show(page, noted, 1);
    await page.locator(".ProseMirror p").first().click();
    await page.keyboard.press("Alt+Meta+m");
    const source = page.getByTestId("comment-source");
    await expect(source).toBeFocused();
    await expect(source).toHaveValue("");
    await page.keyboard.type("Added.");
    await page.keyboard.press("Escape");
    await expect.poll(() => docText(page)).toContain("Added.");
    await expect.poll(() => docText(page)).toContain("A note on the paragraph.");
  });

  test("Command-E inserts a pair of dollars with the caret between them", async ({ page }) => {
    await show(page, { type: "doc", content: [paragraph("Alpha")] }, 0);
    await page.locator(".ProseMirror p").first().click();
    await page.keyboard.press("Alt+Meta+m");
    const source = page.getByTestId("comment-source");
    await expect(source).toBeFocused();
    await page.keyboard.press("Meta+e");
    await expect(source).toHaveValue("$$");
    expect(await source.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(1);
  });

  test("a statement link opens that statement, and an address is handed to the host", async ({ page }) => {
    await show(page, linkedDoc, 1);
    const note = page.getByTestId("comment-note");
    await page.getByRole("button", { name: "Overview" }).click();
    await expect(note).toHaveAttribute("data-state", "idle");
    await expect.poll(() => page.evaluate(() => window.__demo?.statementOpens().at(-1)?.id)).toBe(overview);
    await page.getByRole("button", { name: "Kelley 1955" }).click();
    await expect.poll(() => page.evaluate(() => window.__opened?.at(-1))).toBe("https://example.org/kelley");
  });

  test("crowded notes stay clear, and a chosen note returns to its line", async ({ page }) => {
    const total = commentCount(crowded);
    await show(page, crowded, total);
    const read = () =>
      page.evaluate(() => {
        const notes = [...document.querySelectorAll<HTMLElement>("[data-testid='comment-note']")];
        const layer = notes[0]?.parentElement;
        const frame = layer?.parentElement;
        if (!layer || !frame) return null;
        const layerTop = layer.getBoundingClientRect().top;
        const frameTop = frame.getBoundingClientRect().top;
        const placed = notes.map((note) => {
          const box = note.getBoundingClientRect();
          return {
            pos: Number(note.dataset.pos),
            top: box.top - layerTop,
            bottom: box.bottom - layerTop,
            ideal: Number(note.dataset.ideal),
          };
        });
        return { placed, frameHeight: frame.getBoundingClientRect().height, frameTop, layerTop };
      });
    const idle = await read();
    if (!idle) throw new Error("The crowded notes are missing.");
    const ordered = [...idle.placed].sort((left, right) => left.top - right.top);
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1];
      const current = ordered[index];
      if (!previous || !current) continue;
      expect(current.top).toBeGreaterThanOrEqual(previous.bottom - 0.5);
    }
    for (const note of idle.placed) expect(note.top).toBeGreaterThanOrEqual(note.ideal - 1);
    const lowest = Math.max(...idle.placed.map((note) => note.bottom));
    expect(idle.frameHeight).toBeGreaterThanOrEqual(lowest - 1);
    await page.screenshot({ path: "/tmp/comments-crowded.png", fullPage: true });
    await page.locator("[data-reading][data-clipped='true']").first().screenshot({ path: "/tmp/comments-fade.png" });
    await page.locator("[data-testid='comment-note'][data-pos='478']").first().click({ position: { x: 8, y: 4 } });
    await settle(page);
    const followed = await read();
    if (!followed) throw new Error("The chosen run is missing.");
    const run = [...followed.placed].sort((left, right) => left.top - right.top);
    const fourth = run.find((note) => note.pos === 478);
    const next = run.find((note) => note.pos === 500);
    if (!fourth || !next) throw new Error("The notes at 478 and 500 are missing.");
    const gap = await page.evaluate(() => {
      const used = (host: HTMLElement, name: string) => {
        const probe = document.createElement("div");
        probe.style.position = "absolute";
        probe.style.visibility = "hidden";
        probe.style.height = "0";
        probe.style.width = `var(${name})`;
        host.append(probe);
        const value = probe.getBoundingClientRect().width;
        probe.remove();
        return value;
      };
      let frame = document.querySelector(".ProseMirror")?.parentElement ?? null;
      while (frame && getComputedStyle(frame).position !== "relative") frame = frame.parentElement;
      if (!frame) return { same: 0, different: 0 };
      return { same: used(frame, "--sp-2"), different: used(frame, "--article-gap") };
    });
    const room = fourth.pos === next.pos ? gap.same : gap.different;
    writeFileSync(
      "/tmp/comments-gap.json",
      JSON.stringify({ chosenBottom: fourth.bottom, nextTop: next.top, room, delta: next.top - fourth.bottom }, null, 2),
    );
    expect(Math.abs(next.top - (fourth.bottom + room))).toBeLessThanOrEqual(1);
    const notes = page.getByTestId("comment-note");
    const middle = Math.floor(total / 2);
    await notes.nth(middle).click({ position: { x: 8, y: 4 } });
    await expect(notes.nth(middle)).toHaveAttribute("data-state", "chosen");
    await settle(page);
    await page.screenshot({ path: "/tmp/comments-crowded-chosen.png", fullPage: true });
    const chosen = await read();
    if (!chosen) throw new Error("The chosen note is missing.");
    const picked = chosen.placed[middle];
    if (!picked) throw new Error("The middle note is missing.");
    expect(Math.abs(picked.top - picked.ideal)).toBeLessThanOrEqual(1);
    const again = [...chosen.placed].sort((left, right) => left.top - right.top);
    for (let index = 1; index < again.length; index += 1) {
      const previous = again[index - 1];
      const current = again[index];
      if (!previous || !current) continue;
      expect(current.top).toBeGreaterThanOrEqual(previous.bottom - 0.5);
    }
  });
});

test.describe("footnotes in the column", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });
  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  test("Footnote opens a draft beside the caret, and Escape stores the mark", async ({ page }) => {
    await page.evaluate((value) => window.__demo?.setDoc(value), noted);
    await expect(page.locator(".ProseMirror")).toBeVisible();
    await settle(page);
    await page.locator(".ProseMirror p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.type("\\");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByPlaceholder("Search").fill("Footnote");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const source = page.getByTestId("comment-source");
    await expect(source).toBeFocused();
    await expect(page.getByTestId("footnote-mark")).toHaveText("1");
    await page.keyboard.type("A marked note.");
    await page.keyboard.press("Escape");
    await expect.poll(() => docText(page)).toContain("A marked note.");
    await expect(page.getByTestId("footnote-mark")).toHaveText("1");
    const note = page.locator("[data-kind='footnote']");
    await expect(note).toContainText("A marked note.");
    await expect(note).toContainText("1");
    await expect(page.locator("[data-commented='true']")).toHaveCount(0);
  });
});

test.describe("comments folded into a window", () => {
  test.use({ viewport: { width: 800, height: 800 } });
  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  test("a mark opens the window, and Escape writes the comment there", async ({ page }) => {
    await page.evaluate((value) => window.__demo?.setDoc(value), choiceDoc);
    await expect(page.locator(".ProseMirror")).toBeVisible();
    await expect(page.locator("[data-testid='tiptap-editor'] [data-testid='comment-note']")).toHaveCount(0);
    const mark = page.getByTestId("comment-mark");
    await expect(mark).toBeVisible();
    await mark.click();
    const window = page.getByTestId("comment-window");
    await expect(window).toBeVisible();
    await expect(window).toContainText("choice function");
    await page.screenshot({ path: "/tmp/comments-folded.png", fullPage: true });
    await window.getByTestId("comment-note").click();
    const source = page.getByTestId("comment-source");
    await expect(source).toBeFocused();
    await page.keyboard.type(" More.");
    await page.keyboard.press("Escape");
    await expect(source).toHaveCount(0);
    await expect(window).toBeVisible();
    await expect.poll(() => docText(page)).toContain("More.");
  });
});

test("the least width at which the column unfolds", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await boot(page);
  await show(page, beside, 1);
  let low = 700;
  let high = 1600;
  let least = high;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    await page.setViewportSize({ width: mid, height: 900 });
    const folded = await page.evaluate(() => {
      const used = (host: HTMLElement, name: string) => {
        const probe = document.createElement("div");
        probe.style.position = "absolute";
        probe.style.visibility = "hidden";
        probe.style.height = "0";
        probe.style.width = `var(${name})`;
        host.append(probe);
        const value = probe.getBoundingClientRect().width;
        probe.remove();
        return value;
      };
      let frame = document.querySelector(".ProseMirror")?.parentElement ?? null;
      while (frame && getComputedStyle(frame).position !== "relative") frame = frame.parentElement;
      const sheet = frame?.closest("[data-sheet]");
      if (!frame || !(sheet instanceof HTMLElement)) return true;
      const style = getComputedStyle(sheet);
      const available = sheet.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0);
      return available < used(frame, "--article-grid") - 0.5;
    });
    if (folded) low = mid + 1;
    else {
      least = mid;
      high = mid - 1;
    }
  }
  writeFileSync("/tmp/comments-unfolded-width.txt", String(least));
});
