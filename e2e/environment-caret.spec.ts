/**
 * A renamed environment head is text, and the period after it is only a
 * stylesheet mark. The caret at the start of an empty body must stand after
 * that period, where the next character is drawn. An empty head is the kind's
 * word, also a stylesheet mark, and the caret already stands after it.
 */

import { expect, test, type Page } from "@playwright/test";

type Doc = {
  type: string;
  content?: Doc[];
  text?: string;
  attrs?: Record<string, unknown>;
};

function environment(kind: string, head: string): Doc {
  const headNode: Doc =
    head === "" ? { type: "environmentHead" } : { type: "environmentHead", content: [{ type: "text", text: head }] };
  return {
    type: "doc",
    content: [{ type: "environment", attrs: { kind }, content: [headNode, { type: "paragraph" }] }],
  };
}

async function open(page: Page, doc: Doc, head: string) {
  await page.goto("/#/editor");
  await expect.poll(() => page.evaluate(() => Boolean(window.__demo))).toBe(true);
  await page.evaluate((value) => window.__demo?.setDoc(value), doc);
  await expect.poll(() => page.locator("[data-environment-head]").evaluate((node) => node.textContent ?? "")).toBe(head);
  await page.evaluate(() => window.__demo?.placeCaret("", "start"));
  await expect.poll(() => page.evaluate(() => window.__demo?.caret().focused)).toBe(true);
}

/** The caret's place, the head's right edge, and where one typed letter starts. */
async function places(page: Page) {
  const before = await page.evaluate(() => {
    const anchor = document.querySelector("[data-environment] > p [data-caret-anchor]");
    const head = document.querySelector("[data-environment-head]");
    if (!(anchor instanceof HTMLElement) || !(head instanceof HTMLElement)) return null;
    return { anchor: anchor.getBoundingClientRect().left, head: head.getBoundingClientRect().right };
  });
  await page.keyboard.type("x");
  const letter = await page.evaluate(() => {
    const paragraph = document.querySelector("[data-environment] > p");
    if (!paragraph) return null;
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.textContent === "x") {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect().left;
      }
      node = walker.nextNode();
    }
    return null;
  });
  return { before, letter };
}

declare global {
  interface Window {
    __demo?: {
      setDoc(doc: Doc): void;
      placeCaret(text: string, at: "start" | "end" | number): void;
      caret(): { focused: boolean };
    };
  }
}

test("a renamed proof keeps the caret after the period", async ({ page }) => {
  await open(page, environment("proof", "Proof outline"), "Proof outline");
  const { before, letter } = await places(page);
  expect(before).not.toBeNull();
  expect(before!.anchor).toBeGreaterThanOrEqual(before!.head - 0.5);
  expect(letter).toBeCloseTo(before!.anchor, 0);
});

test("a renamed paragraph keeps the caret after the period", async ({ page }) => {
  await open(page, environment("paragraph", "Proof outline"), "Proof outline");
  const { before, letter } = await places(page);
  expect(before).not.toBeNull();
  expect(before!.anchor).toBeGreaterThanOrEqual(before!.head - 0.5);
  expect(letter).toBeCloseTo(before!.anchor, 0);
});

test("an empty proof head keeps the caret after the period", async ({ page }) => {
  await open(page, environment("proof", ""), "");
  const { before, letter } = await places(page);
  expect(before).not.toBeNull();
  expect(before!.anchor).toBeGreaterThanOrEqual(before!.head - 0.5);
  expect(letter).toBeCloseTo(before!.anchor, 0);
});
