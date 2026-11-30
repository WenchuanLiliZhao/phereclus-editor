/**
 * An environment is inserted with the caret in the body.
 * An empty head keeps the kind's word. A head that ends in punctuation
 * takes no further period.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../../document/node.ts";
import { bindFormLabels, formKindSet } from "../../../notation/notation.ts";
import { bindEnvironmentPanel } from "../../../blocks/environment/head.ts";
import { dropQedMarks, insertEnvironment } from "./index.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { storedJSON } from "../schema/stored.ts";

function editorWith(content: DocNode | string) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({
    element,
    extensions: tiptapExtensions(),
    content: typeof content === "string" ? content : (content as JSONContent),
  });
}

function proofDoc(head?: DocNode): DocNode {
  return {
    type: "doc",
    content: [
      {
        type: "environment",
        attrs: { kind: "proof" },
        content: [head ?? { type: "environmentHead" }, { type: "paragraph", content: [{ type: "text", text: "Body" }] }],
      },
    ],
  };
}

describe("environments", () => {
  test("inserts a proof and leaves the caret in the body", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    editor.commands.setTextSelection(1);
    const pos = insertEnvironment(editor, "proof", undefined, formKindSet([]));
    expect(pos).toBe(0);
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.doc.firstChild?.type.name).toBe("environment");
    const head = editor.view.dom.querySelector("[data-environment-head]");
    expect(head?.getAttribute("data-label")).toBe("Proof");
    expect(head?.hasAttribute("data-empty")).toBe(true);
    editor.destroy();
  });

  test("the caret anchor stands at the start of the first paragraph", () => {
    const renamed = editorWith(proofDoc({ type: "environmentHead", content: [{ type: "text", text: "Proof outline" }] }));
    const anchor = renamed.view.dom.querySelector("[data-environment] > p [data-caret-anchor]");
    expect(anchor).not.toBeNull();
    expect(anchor?.closest("[data-environment-head]")).toBeNull();
    renamed.destroy();

    const empty = editorWith({
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [{ type: "environmentHead" }, { type: "paragraph" }],
        },
      ],
    });
    expect(empty.view.dom.querySelector("[data-environment] > p [data-caret-anchor]")).not.toBeNull();
    empty.destroy();

    const formula = editorWith({
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [{ type: "environmentHead" }, { type: "blockMath", attrs: { latex: "x" } }],
        },
      ],
    });
    expect(formula.view.dom.querySelector("[data-caret-anchor]")).toBeNull();
    formula.destroy();
  });

  test("a replaced head keeps its words, and a final period is not doubled", () => {
    const editor = editorWith(proofDoc({ type: "environmentHead", content: [{ type: "text", text: "Sketch" }] }));
    const head = editor.view.dom.querySelector("[data-environment-head]");
    expect(head?.textContent).toBe("Sketch");
    expect(head?.hasAttribute("data-label")).toBe(false);
    expect(head?.hasAttribute("data-punct")).toBe(false);
    editor.destroy();

    const ended = editorWith(proofDoc({ type: "environmentHead", content: [{ type: "text", text: "Done." }] }));
    expect(ended.view.dom.querySelector("[data-environment-head]")?.hasAttribute("data-punct")).toBe(true);
    ended.destroy();
  });

  test("a notebook form supplies the word of an empty head", () => {
    bindFormLabels([{ id: "remark", label: "Remark", description: "", titleItalic: true, titleBold: false, body: "normal" }]);
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "remark" },
          content: [{ type: "environmentHead" }, { type: "paragraph" }],
        },
      ],
    });
    expect(editor.view.dom.querySelector("[data-environment-head]")?.getAttribute("data-label")).toBe("Remark");
    editor.destroy();
    bindFormLabels([]);
  });

});

function press(editor: Editor, key: string): boolean {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  return editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, event)) === true;
}

function caretIn(editor: Editor, type: string) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (node.type.name !== type) return;
    pos = position + node.nodeSize - 1;
    return false;
  });
  if (pos < 0) throw new Error(`No ${type}.`);
  editor.commands.setTextSelection(pos);
}

describe("environment head", () => {
  test("a click opens the menu and does not move the caret into the head", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Above" }] }, proofDoc().content?.[0] ?? { type: "paragraph" }],
    });
    const above = 1;
    editor.commands.setTextSelection(above);
    const before = editor.state.selection.from;
    const calls: number[] = [];
    bindEnvironmentPanel((_view, pos) => {
      calls.push(pos);
    });
    const head = editor.view.dom.querySelector("[data-environment-head]");
    expect(head).toBeInstanceOf(HTMLElement);
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    head?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(calls).toHaveLength(1);
    expect(editor.state.doc.nodeAt(calls[0] ?? -1)?.type.name).toBe("environment");
    expect(editor.state.selection.from).toBe(before);
    bindEnvironmentPanel(null);
    editor.destroy();
  });
});

describe("environment keys", () => {
  test("Enter in the last paragraph stays, and Enter on the empty paragraph leaves", () => {
    const editor = editorWith(proofDoc());
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("environment");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).not.toBe("environment");
    expect(editor.state.doc.child(0).type.name).toBe("environment");
    expect(editor.state.doc.child(0).textContent).toBe("Body");
    editor.commands.undo();
    expect(editor.state.selection.$from.node(-1).type.name).toBe("environment");
    editor.destroy();
  });
});

describe("a proof square", () => {
  test("the last paragraph draws one square, and Enter moves it onto the new paragraph", () => {
    const editor = editorWith(proofDoc());
    expect(editor.view.dom.querySelectorAll("[data-qed]")).toHaveLength(1);
    expect(editor.view.dom.querySelector("[data-environment] p [data-qed]")).not.toBeNull();
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    const paragraphs = editor.view.dom.querySelectorAll("[data-environment] > p");
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]?.querySelector("[data-qed]")).toBeNull();
    // The new paragraph is empty, so the square is drawn over its line from the line after it.
    expect(paragraphs[1]?.querySelector("[data-qed]")).toBeNull();
    expect(paragraphs[1]?.nextElementSibling?.matches("[data-qed-over]")).toBe(true);
    expect(paragraphs[1]?.nextElementSibling?.querySelector("[data-qed]")).not.toBeNull();
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).not.toBe("environment");
    expect(JSON.stringify(storedJSON(editor))).not.toContain('"qed"');
    expect(editor.view.dom.querySelectorAll("[data-qed]")).toHaveLength(1);
    editor.destroy();
  });

  test("an environment that is not a proof draws no square", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "paragraph" },
          content: [{ type: "environmentHead" }, { type: "paragraph", content: [{ type: "text", text: "Note" }] }],
        },
      ],
    });
    expect(editor.view.dom.querySelector("[data-qed]")).toBeNull();
    editor.destroy();
  });

  test("a proof that ends in a formula draws the square on its own line", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [{ type: "environmentHead" }, { type: "blockMath", attrs: { latex: "x" } }],
        },
      ],
    });
    expect(editor.view.dom.querySelector("[data-environment] [data-qed-line] [data-qed]")).not.toBeNull();
    expect(editor.view.dom.querySelector("[data-environment] p [data-qed]")).toBeNull();
    editor.destroy();
  });
});

describe("dropQedMarks", () => {
  test("removes a mark and the space before it, and leaves a page without one unchanged", () => {
    const marked: DocNode = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "The intersection is empty. " },
            { type: "qed", attrs: { kind: "end" } },
          ],
        },
      ],
    };
    expect(dropQedMarks(marked)).toEqual({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "The intersection is empty." }] }],
    });
    const plain: DocNode = { type: "doc", content: [{ type: "paragraph" }] };
    expect(dropQedMarks(plain)).toBe(plain);
  });
});
