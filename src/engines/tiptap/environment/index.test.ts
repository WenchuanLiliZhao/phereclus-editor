/**
 * An environment is inserted with the caret in the body.
 * An empty head keeps the kind's word. A head that ends in punctuation
 * takes no further period. A qed mark replaces a slash.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../../document/node.ts";
import { bindFormLabels, formKindSet } from "../../../notation/notation.ts";
import { insertEnvironment, insertQed } from "./index.ts";
import { tiptapExtensions } from "../schema/index.ts";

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

  test("a qed mark replaces the slash, and a head refuses it", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "End\\" }] }] });
    editor.commands.setTextSelection(5);
    expect(insertQed(editor, "end", { from: 4, to: 5 })).toBe(true);
    const mark = editor.state.doc.firstChild?.lastChild;
    expect(mark?.type.name).toBe("qed");
    expect(mark?.attrs.kind).toBe("end");
    expect(editor.view.dom.querySelector("[data-qed]")?.getAttribute("data-qed")).toBe("end");
    editor.destroy();

    const head = editorWith(
      proofDoc({ type: "environmentHead", content: [{ type: "text", text: "\\" }] }),
    );
    let from = -1;
    head.state.doc.descendants((node, pos) => {
      if (node.type.name === "environmentHead") from = pos + 1;
    });
    const parent = head.state.doc.resolve(from).parent.type;
    expect(parent.name).toBe("environmentHead");
    expect(insertQed(head, "step", { from, to: from + 1 })).toBe(false);
    head.destroy();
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
