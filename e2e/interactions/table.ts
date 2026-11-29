/**
 * The shape of an interaction item and the runner that turns it into tests.
 *
 * An item is one rule of the editor, kept in its own `*.spec.ts` file in this
 * directory. Each row of the item loads a document, places the caret in the
 * first text block whose text is `caret.text`, and runs its steps in order. An
 * `expect` step compares the caret with the fields it names, and only those.
 * A text caret is also expected to have focus and to stand where the browser
 * draws it, unless the step says otherwise.
 *
 * `cite` states the rule the item rests on, or the report it came from when no
 * rule says it. An expectation is changed only when that rule changes, never
 * to make a row pass.
 */

import { expect, test, type Page } from "@playwright/test";
import type { DemoApi } from "../../src/lab/demo.ts";

export type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

export type CaretExpect = {
  kind?: "text" | "node" | "other";
  node?: string | null;
  parent?: string;
  within?: string[];
  index?: number;
  offset?: number;
  atEnd?: boolean;
  text?: string;
  focused?: boolean;
  domAgrees?: boolean | null;
};

export type Step =
  | { press: string }
  | { type: string }
  /** A click on the middle of the last line of the block, `dx` pixels right of its last character. */
  | { clickAfter: string; dx: number }
  | { expect: CaretExpect }
  /**
   * The document matches: every list has the length given, and a node may carry attributes the step does not name.
   * With `exact`, the document equals `doc`, so an attribute the step leaves out must be absent.
   */
  | { doc: Doc; exact?: boolean };

export type Row = {
  name: string;
  doc: Doc;
  caret?: { text: string; at: "start" | "end" | number };
  steps: Step[];
};

export type Item = {
  name: string;
  cite: string;
  rows: Row[];
};

const text = (value: string): Doc[] => (value === "" ? [] : [{ type: "text", text: value }]);
/** An empty text block is stored with no `content`, so the helpers write it that way. */
const textblock = (type: string, content: Doc[]): Doc => (content.length === 0 ? { type } : { type, content });
export const p = (value: string): Doc => textblock("paragraph", text(value));
export const page = (...content: Doc[]): Doc => ({ type: "doc", content });
export const proof = (...body: Doc[]): Doc => ({
  type: "environment",
  attrs: { kind: "proof" },
  content: [{ type: "environmentHead" }, ...body],
});
export const theorem = (name: string, ...body: Doc[]): Doc => ({
  type: "statement",
  attrs: { kind: "theorem", id: "row-theorem" },
  content: [textblock("statementName", text(name)), ...body],
});
export const quote = (...body: Doc[]): Doc => ({ type: "blockquote", content: body });
export const bullets = (...items: Doc[][]): Doc => ({
  type: "bulletList",
  content: items.map((content) => ({ type: "listItem", content })),
});
/** A table whose first row is the head. Each cell holds one paragraph. */
export const grid = (...rows: string[][]): Doc => ({
  type: "table",
  content: rows.map((cells, row) => ({
    type: "tableRow",
    content: cells.map((cell) => ({ type: row === 0 ? "tableHeader" : "tableCell", content: [p(cell)] })),
  })),
});
export const math = (latex: string): Doc => ({ type: "inlineMath", attrs: { latex } });
export const display = (latex: string): Doc => ({ type: "blockMath", attrs: { latex } });
/** A paragraph of inline nodes; a string is text. */
export const line = (...parts: (string | Doc)[]): Doc =>
  textblock("paragraph", parts.flatMap((part) => (typeof part === "string" ? text(part) : [part])));

type LabWindow = Window & { __demo?: DemoApi };

async function setDoc(page: Page, doc: Doc) {
  await page.evaluate((value) => (window as LabWindow).__demo?.setDoc(value as never), doc);
  await expect.poll(() => page.getByTestId("doc-json").textContent()).toBe(JSON.stringify(doc));
  await expect(page.locator(".ProseMirror")).toBeVisible();
}

async function settle(page: Page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

function withDefaults(expected: CaretExpect): CaretExpect {
  if (expected.kind === "node") return expected;
  return { focused: true, domAgrees: true, ...expected };
}

async function runRow(page: Page, item: Item, row: Row) {
  await setDoc(page, row.doc);
  if (row.caret) {
    const { text, at } = row.caret;
    await page.evaluate(([value, place]) => (window as LabWindow).__demo?.placeCaret(value, place), [text, at] as const);
    await expect.poll(() => page.evaluate(() => (window as LabWindow).__demo?.caret().focused)).toBe(true);
    await settle(page);
  }
  for (const [index, step] of row.steps.entries()) {
    if ("press" in step) await page.keyboard.press(step.press);
    else if ("type" in step) await page.keyboard.type(step.type);
    else if ("clickAfter" in step) {
      const point = await page.evaluate(
        ([value, dx]) => (window as LabWindow).__demo?.pointAfter(value, dx),
        [step.clickAfter, step.dx] as const,
      );
      if (!point) throw new Error("The lab measured no point.");
      await page.mouse.click(point.x, point.y);
    } else if ("doc" in step) {
      const live = expect.poll(() => page.evaluate(() => (window as LabWindow).__demo?.getDoc()), {
        message: `step ${index + 1} of "${row.name}" (${item.cite})`,
      });
      if (step.exact) await live.toEqual(step.doc);
      else await live.toMatchObject(step.doc);
    } else {
      await settle(page);
      const caret = await page.evaluate(() => (window as LabWindow).__demo?.caret());
      expect(caret, `step ${index + 1} of "${row.name}" (${item.cite})`).toMatchObject(withDefaults(step.expect));
    }
  }
}

/** Registers one test per row of the item. */
export function interaction(item: Item): void {
  test.describe(item.name, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/#/editor");
      await expect.poll(() => page.evaluate(() => Boolean((window as LabWindow).__demo))).toBe(true);
    });
    for (const row of item.rows) {
      test(row.name, ({ page }) => runRow(page, item, row));
    }
  });
}
