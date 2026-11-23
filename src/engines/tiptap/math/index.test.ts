/**
 * The drawing of a formula, and which editor a click opens.
 */

import { describe, expect, test } from "vitest";
import { bindMathOpen, latexRenders } from "./index.ts";

import { editorWith } from "./testing.ts";

describe("formula drawing", () => {
  test("an empty string renders and a broken command does not", () => {
    expect(latexRenders("", false)).toBe(true);
    expect(latexRenders("x^2", false)).toBe(true);
    expect(latexRenders("\\frac{a}{b}", false)).toBe(true);
    expect(latexRenders("\\", false)).toBe(false);
    expect(latexRenders("\\nope", false)).toBe(false);
  });

  test("a change inside a drawn formula is not read as an edit", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "a" }, { type: "inlineMath", attrs: { latex: "x" } }] },
        { type: "blockMath", attrs: { latex: "y" } },
      ],
    });
    const views: { ignoreMutation(m: unknown): boolean }[] = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name !== "inlineMath" && node.type.name !== "blockMath") return;
      const dom = editor.view.nodeDOM(pos) as (Node & { pmViewDesc?: { ignoreMutation(m: unknown): boolean } }) | null;
      if (dom?.pmViewDesc) views.push(dom.pmViewDesc);
    });
    expect(views).toHaveLength(2);
    for (const view of views) {
      expect(view.ignoreMutation({ type: "attributes", target: document.body })).toBe(true);
      expect(view.ignoreMutation({ type: "childList", target: document.body })).toBe(true);
    }
    editor.destroy();
  });


  test("a click opens the formula of the editor that drew it", () => {
    const content = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "inlineMath", attrs: { latex: "x" } }] }],
    };
    const first = editorWith(content);
    const second = editorWith(content);
    const opened: string[] = [];
    bindMathOpen(first, () => opened.push("first"));
    bindMathOpen(second, () => opened.push("second"));
    const drawn = second.view.dom.querySelector(".tiptap-mathematics-render");
    drawn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(opened).toEqual(["second"]);
    bindMathOpen(first, null);
    bindMathOpen(second, null);
    first.destroy();
    second.destroy();
  });

});
