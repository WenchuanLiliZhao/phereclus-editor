/**
 * The outline of an inline atom, and of inline code, when the cursor is on it.
 * A selected block is not outlined.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";
import { inlineFocusClass } from "./inline-focus.ts";

const line: JSONContent = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "a" },
        { type: "inlineMath", attrs: { latex: "x" } },
        { type: "text", text: "b" },
        { type: "text", text: "code", marks: [{ type: "code" }] },
        { type: "text", text: "d" },
        { type: "statementRef", attrs: { target: "s" } },
        { type: "text", text: "e" },
        { type: "mention", attrs: { id: "@wiki-a" } },
      ],
    },
    { type: "blockMath", attrs: { latex: "y" } },
  ],
};

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content });
}

function positionOf(editor: Editor, name: string): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.type.name === name) found = pos;
  });
  return found;
}

function codePosition(editor: Editor): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.isText && node.marks.some((mark) => mark.type.name === "code")) found = pos + 1;
  });
  return found;
}

function focused(editor: Editor): Element | null {
  return editor.view.dom.querySelector(`.${inlineFocusClass}`);
}

function selectNode(editor: Editor, name: string) {
  const pos = positionOf(editor, name);
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
}

describe("inline focus", () => {
  test("the cursor on an inline atom outlines that atom, and a block stays plain", () => {
    const editor = editorWith(line);
    selectNode(editor, "inlineMath");
    expect(focused(editor)?.getAttribute("data-type")).toBe("inline-math");

    selectNode(editor, "statementRef");
    expect(focused(editor)?.getAttribute("data-statement-ref")).toBe("s");

    const mention = positionOf(editor, "mention");
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, mention)));
    expect(focused(editor)?.getAttribute("data-mention")).toBe("@wiki-a");

    const block = positionOf(editor, "blockMath");
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, block)));
    expect(focused(editor)).toBeNull();

    editor.commands.setTextSelection(1);
    expect(focused(editor)).toBeNull();
    editor.destroy();
  });

  test("a caret inside inline code outlines the code", () => {
    const editor = editorWith(line);
    const at = codePosition(editor);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, at)));
    expect(focused(editor)?.tagName).toBe("CODE");
    const after = positionOf(editor, "statementRef");
    editor.commands.setTextSelection(after);
    expect(focused(editor)).toBeNull();
    editor.destroy();
  });
});
