/**
 * A run of sibling blocks selected from the margin.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";
import { handleEditorKey } from "./keys.ts";
import { BlockRangeSelection, selectBlocks, selectedBlockPositions } from "./block-range.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content });
}

function press(editor: Editor, key: string, init?: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  handleEditorKey(editor, event, { mention: false });
  return event;
}

const three = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Alpha" }] },
    { type: "paragraph", content: [{ type: "text", text: "Beta" }] },
    { type: "paragraph", content: [{ type: "text", text: "Gamma" }] },
  ],
};

describe("block range", () => {
  test("one block is a node selection and two blocks are a range", () => {
    const editor = editorWith(three);
    const second = editor.state.doc.child(0).nodeSize;
    const one = selectBlocks(editor.state.doc, 0, 0);
    expect(one).not.toBeInstanceOf(BlockRangeSelection);
    expect(one?.from).toBe(0);
    const range = selectBlocks(editor.state.doc, 0, second);
    expect(range).toBeInstanceOf(BlockRangeSelection);
    editor.view.dispatch(editor.state.tr.setSelection(range!));
    expect(selectedBlockPositions(editor.state)).toEqual([0, second]);
    expect(editor.state.selection.content().content.childCount).toBe(2);
    expect(editor.state.selection.content().content.textBetween(0, editor.state.selection.content().size, "\n")).toBe(
      "Alpha\nBeta",
    );
    editor.destroy();
  });

  test("Backspace deletes the range and leaves the block that follows", () => {
    const editor = editorWith(three);
    const range = selectBlocks(editor.state.doc, 0, editor.state.doc.child(0).nodeSize);
    editor.view.dispatch(editor.state.tr.setSelection(range!));
    press(editor, "Backspace");
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.textContent).toBe("Gamma");
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    editor.destroy();
  });

  test("deleting every block leaves an empty line", () => {
    const editor = editorWith(three);
    const last = editor.state.doc.content.size - editor.state.doc.lastChild!.nodeSize;
    const range = selectBlocks(editor.state.doc, 0, last);
    editor.view.dispatch(editor.state.tr.setSelection(range!));
    press(editor, "Delete");
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.textContent).toBe("");
    expect(editor.state.doc.child(0).type.name).toBe("paragraph");
    editor.destroy();
  });

  test("Escape and Enter put the caret in the first block", () => {
    const editor = editorWith(three);
    const range = selectBlocks(editor.state.doc, 0, editor.state.doc.child(0).nodeSize);
    editor.view.dispatch(editor.state.tr.setSelection(range!));
    press(editor, "Escape");
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.$from.parent.textContent).toBe("Alpha");
    editor.view.dispatch(editor.state.tr.setSelection(range!));
    press(editor, "Enter");
    expect(editor.state.selection.$from.parent.textContent).toBe("Alpha");
    editor.destroy();
  });

  test("an arrow moves the range and Shift extends it", () => {
    const editor = editorWith(three);
    const range = selectBlocks(editor.state.doc, 0, editor.state.doc.child(0).nodeSize);
    editor.view.dispatch(editor.state.tr.setSelection(range!));
    press(editor, "ArrowDown");
    expect(selectedBlockPositions(editor.state)).toEqual([
      editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize,
    ]);
    expect(editor.state.doc.nodeAt(editor.state.selection.from)?.textContent).toBe("Gamma");
    press(editor, "ArrowUp", { shiftKey: true });
    expect(editor.state.selection).toBeInstanceOf(BlockRangeSelection);
    expect(selectedBlockPositions(editor.state)).toHaveLength(2);
    editor.destroy();
  });

  test("Escape lets a block that no block holds go", () => {
    const editor = editorWith(three);
    editor.commands.setTextSelection(2);
    press(editor, "Escape");
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(selectedBlockPositions(editor.state)).toEqual([0]);
    press(editor, "Escape");
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(selectedBlockPositions(editor.state)).toEqual([]);
    expect(editor.state.selection.$from.parent.textContent).toBe("Alpha");
    editor.destroy();
  });

  test("a text selection is not a block range", () => {
    const editor = editorWith(three);
    editor.commands.setTextSelection(1);
    expect(selectedBlockPositions(editor.state)).toEqual([]);
    editor.destroy();
  });
});
