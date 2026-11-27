/**
 * The drawing of a page reference.
 * The number and the title come from the index, and a change of that index
 * is not an edit of the document.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "../../engines/tiptap/schema/index.ts";
import { pageRefText } from "./index.ts";
import { publishPageTargets, type PageTarget } from "./targets.ts";

const numbered: PageTarget = { id: "lab-chapter", title: "Curves", word: "Chapter", numeral: "2" };
const bare: PageTarget = { id: "lab-preface", title: "Preface", word: "", numeral: "" };

function chapter(numeral: string): PageTarget {
  return { id: "lab-chapter", title: "Curves", word: "Chapter", numeral };
}

function refs(items: { target: string; form: string }[]): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: items.map((item) => ({ type: "pageRef", attrs: item })),
      },
    ],
  };
}

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content });
}

function publish(editor: Editor, targets: PageTarget[]) {
  publishPageTargets(editor, new Map(targets.map((item) => [item.id, item])));
}

function refSpan(editor: Editor, target: string, form: string): HTMLElement {
  const span = editor.view.dom.querySelector(`[data-page-ref="${target}"][data-form="${form}"]`);
  if (!(span instanceof HTMLElement)) throw new Error(`No ${form} reference to ${target}.`);
  return span;
}

const drawn = [
  { target: "lab-chapter", form: "full" },
  { target: "lab-chapter", form: "number" },
  { target: "lab-chapter", form: "name" },
  { target: "gone", form: "full" },
];

describe("page reference text", () => {
  test("reads each form of a numbered page, an unnumbered page, and a missing page", () => {
    expect(pageRefText("full", numbered)).toBe("Chapter 2");
    expect(pageRefText("number", numbered)).toBe("2");
    expect(pageRefText("name", numbered)).toBe("Curves");
    expect(pageRefText("full", bare)).toBe("Preface");
    expect(pageRefText("number", bare)).toBe("Preface");
    expect(pageRefText("name", bare)).toBe("Preface");
    expect(pageRefText("full", undefined)).toBe("??");
    expect(pageRefText("number", undefined)).toBe("??");
    expect(pageRefText("name", undefined)).toBe("??");
  });
});

describe("page reference drawing", () => {
  test("draws the three forms and a missing target from the index", () => {
    const editor = editorWith(refs(drawn));
    publish(editor, [numbered]);
    expect(refSpan(editor, "lab-chapter", "full").textContent).toBe("Chapter 2");
    expect(refSpan(editor, "lab-chapter", "number").textContent).toBe("2");
    expect(refSpan(editor, "lab-chapter", "name").textContent).toBe("Curves");
    const missing = refSpan(editor, "gone", "full");
    expect(missing.textContent).toBe("??");
    expect(missing.getAttribute("data-missing")).toBe("");
    expect(missing.getAttribute("data-page-ref")).toBe("gone");
    expect(refSpan(editor, "lab-chapter", "full").hasAttribute("data-missing")).toBe(false);
    editor.destroy();
  });

  test("a new numeral changes the drawing and is not an undo step", () => {
    const editor = editorWith(refs(drawn));
    const full = refSpan(editor, "lab-chapter", "full");
    expect(full.textContent).toBe("??");
    expect(full.getAttribute("data-missing")).toBe("");
    expect(editor.can().undo()).toBe(false);
    const before = editor.getJSON();
    publish(editor, [chapter("2")]);
    expect(full.isConnected).toBe(true);
    expect(full.textContent).toBe("Chapter 2");
    expect(refSpan(editor, "lab-chapter", "number").textContent).toBe("2");
    expect(refSpan(editor, "lab-chapter", "name").textContent).toBe("Curves");
    expect(refSpan(editor, "gone", "full").textContent).toBe("??");
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);
    publish(editor, [chapter("9")]);
    expect(refSpan(editor, "lab-chapter", "full")).toBe(full);
    expect(full.textContent).toBe("Chapter 9");
    expect(full.getAttribute("data-form")).toBe("full");
    expect(full.hasAttribute("data-missing")).toBe(false);
    expect(refSpan(editor, "lab-chapter", "number").textContent).toBe("9");
    expect(refSpan(editor, "lab-chapter", "name").textContent).toBe("Curves");
    expect(refSpan(editor, "gone", "full").getAttribute("data-missing")).toBe("");
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);
    editor.destroy();
  });
});
