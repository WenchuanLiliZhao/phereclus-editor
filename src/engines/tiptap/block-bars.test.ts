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

  test("a quotation and a list give a bar to the block inside, and a one-line item does not", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "First" }] },
            { type: "paragraph", content: [{ type: "text", text: "Second" }] },
          ],
        },
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Only" }] }] },
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Line" }] },
                { type: "paragraph", content: [{ type: "text", text: "More" }] },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] }],
        },
      ],
    });
    const doc = () => editor.state.doc;
    const at = (text: string) => {
      let found = 0;
      doc().descendants((node, pos) => {
        if (node.isText && node.text === text) found = pos;
      });
      return found;
    };

    expect(blockBarChain(doc(), at("Second")).map((bar) => [bar.depth, bar.nodeName])).toEqual([
      [1, "blockquote"],
      [2, "paragraph"],
    ]);
    expect(blockBarChain(doc(), at("Only")).map((bar) => [bar.depth, bar.nodeName])).toEqual([
      [1, "bulletList"],
      [2, "listItem"],
    ]);
    expect(blockBarChain(doc(), at("More")).map((bar) => [bar.depth, bar.nodeName])).toEqual([
      [1, "bulletList"],
      [2, "listItem"],
      [3, "paragraph"],
    ]);
    expect(blockBarChain(doc(), at("One")).map((bar) => bar.nodeName)).toEqual(["orderedList", "listItem"]);

    const quote = blockBarChain(doc(), at("Second"));
    expect(quote.every((bar) => bar.edgePos === quote[0]?.pos)).toBe(true);
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(doc(), quote[1]?.pos ?? 0)));
    expect(focusBarChain(doc(), editor.state.selection).map((bar) => bar.nodeName)).toEqual(["blockquote", "paragraph"]);
    expect(handleEditorKey(editor, new KeyboardEvent("keydown", { key: "Escape" }), { mention: false })).toBe(true);
    expect(editor.state.selection instanceof NodeSelection && editor.state.selection.node.type.name).toBe("blockquote");
    // The quotation is a child of the document, so the next Escape lets it go.
    expect(handleEditorKey(editor, new KeyboardEvent("keydown", { key: "Escape" }), { mention: false })).toBe(true);
    expect(editor.state.selection instanceof NodeSelection).toBe(false);
    editor.destroy();
  });

  test("Alt-Shift moves a paragraph inside a quotation and an item inside a list", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "First" }] },
            { type: "paragraph", content: [{ type: "text", text: "Second" }] },
          ],
        },
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Alpha" }] }] },
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Beta" }] }] },
          ],
        },
      ],
    });
    const paragraph = blockBarChain(editor.state.doc, (() => {
      let found = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === "Second") found = pos;
      });
      return found;
    })());
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, paragraph[1]?.pos ?? 0)));
    expect(
      handleEditorKey(
        editor,
        new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, shiftKey: true }),
        { mention: false },
      ),
    ).toBe(true);
    expect(editor.state.doc.child(0).child(0).textContent).toBe("Second");
    expect(editor.state.doc.child(0).child(1).textContent).toBe("First");

    const item = blockBarChain(editor.state.doc, (() => {
      let found = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === "Beta") found = pos;
      });
      return found;
    })());
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, item[1]?.pos ?? 0)));
    expect(
      handleEditorKey(
        editor,
        new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, shiftKey: true }),
        { mention: false },
      ),
    ).toBe(true);
    const list = editor.state.doc.child(1);
    expect(list.child(0).textContent).toBe("Beta");
    expect(list.child(1).textContent).toBe("Alpha");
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

  test("Alt-Shift moves a body block and not the name, and Escape climbs to the statement and lets it go", () => {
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
    expect(handleEditorKey(editor, new KeyboardEvent("keydown", { key: "Escape" }), { mention: false })).toBe(true);
    expect(editor.state.selection instanceof NodeSelection).toBe(false);
    editor.destroy();
  });

  test("Alt-Shift moves a statement and keeps its id", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Before" }] }, statement],
    });
    const statementPos = editor.state.doc.child(0).nodeSize;
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, statementPos)));
    expect(
      handleEditorKey(
        editor,
        new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, shiftKey: true, bubbles: true }),
        { mention: false },
      ),
    ).toBe(true);
    expect(editor.state.doc.child(0).type.name).toBe("statement");
    expect(editor.state.doc.child(0).attrs.id).toBe("t");
    expect(editor.state.doc.child(1).textContent).toBe("Before");
    editor.destroy();
  });
});
