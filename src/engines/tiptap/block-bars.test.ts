/**
 * The chain of bars beside a block, and the move that deletes a statement
 * whose only body block leaves it.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";
import { blockBarChain, focusBarChain, relocateOnlyBody } from "./block-bars.ts";
import { handleEditorKey } from "./keys.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content });
}

const statement = {
  type: "statement",
  attrs: { kind: "theorem", id: "t" },
  content: [
    { type: "statementName" },
    { type: "paragraph", content: [{ type: "text", text: "One" }] },
    { type: "paragraph", content: [{ type: "text", text: "Two" }] },
  ],
};

describe("block bars", () => {
  test("a top-level paragraph is one bar, and a statement body is two", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Above" }] }, statement],
    });
    const doc = () => editor.state.doc;
    const top = doc().child(0);
    expect(blockBarChain(doc(), 1).map((bar) => bar.nodeName)).toEqual([top.type.name]);
    expect(blockBarChain(doc(), 1)[0]?.depth).toBe(1);

    let namePos = 0;
    let bodyPos = 0;
    doc().descendants((node, pos) => {
      if (node.type.name === "statementName") namePos = pos + 1;
      if (node.type.name === "paragraph" && node.textContent === "Two") bodyPos = pos + 1;
    });
    expect(blockBarChain(doc(), namePos).map((bar) => bar.nodeName)).toEqual(["statement"]);
    expect(blockBarChain(doc(), bodyPos).map((bar) => [bar.depth, bar.nodeName])).toEqual([
      [1, "statement"],
      [2, "paragraph"],
    ]);

    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc(), bodyPos)));
    expect(focusBarChain(doc(), editor.state.selection).map((bar) => bar.depth)).toEqual([1, 2]);
    const paragraph = blockBarChain(doc(), bodyPos)[1];
    if (!paragraph) throw new Error("The body has no bar.");
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(doc(), paragraph.pos)));
    expect(focusBarChain(editor.state.doc, editor.state.selection).map((bar) => bar.nodeName)).toEqual([
      "statement",
      "paragraph",
    ]);
    editor.destroy();
  });

  test("dragging out the only body block deletes the statement, and undo restores it", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "lemma", id: "only" },
          content: [{ type: "statementName" }, { type: "paragraph", content: [{ type: "text", text: "Body" }] }],
        },
        { type: "paragraph", content: [{ type: "text", text: "After" }] },
      ],
    });
    const statementPos = 0;
    const after = editor.state.doc.child(0).nodeSize;
    const tr = relocateOnlyBody(editor.state, statementPos, after);
    expect(tr).not.toBeNull();
    if (!tr) return;
    editor.view.dispatch(tr);
    expect(editor.state.doc.child(0).type.name).not.toBe("statement");
    expect(editor.state.doc.textContent).toContain("Body");
    editor.commands.undo();
    expect(editor.state.doc.child(0).type.name).toBe("statement");
    expect(editor.state.doc.child(0).textContent).toContain("Body");
    editor.destroy();
  });

  test("Alt-Shift moves a body block and not the name, and Escape climbs to the statement", () => {
    const editor = editorWith({ type: "doc", content: [statement, { type: "paragraph" }] });
    let second = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "paragraph" && node.textContent === "Two") second = pos;
    });
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, second)));
    const event = (key: string) =>
      new KeyboardEvent("keydown", { key, altKey: true, shiftKey: true, bubbles: true });
    expect(handleEditorKey(editor, event("ArrowUp"), { mention: false })).toBe(true);
    const moved = editor.state.selection;
    expect(moved instanceof NodeSelection && moved.node.textContent).toBe("Two");
    const statementNode = editor.state.doc.child(0);
    expect(statementNode.child(1).textContent).toBe("Two");
    expect(statementNode.child(0).type.name).toBe("statementName");
    expect(handleEditorKey(editor, new KeyboardEvent("keydown", { key: "Escape" }), { mention: false })).toBe(true);
    expect(editor.state.selection instanceof NodeSelection && editor.state.selection.node.type.name).toBe("statement");
    expect(handleEditorKey(editor, new KeyboardEvent("keydown", { key: "Escape" }), { mention: false })).toBe(false);
    editor.destroy();
  });
});
