/**
 * Inserting a formula and writing its source back.
 */

import { NodeSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { storedJSON } from "../schema/stored.ts";
import { commitMath, insertMath } from "./insert.ts";
import { showPreview } from "./preview.ts";

import { editorWith, latexOf } from "./testing.ts";

describe("formula insertion", () => {
  test("a cursor inserts an empty inline formula", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }],
    });
    editor.commands.setTextSelection(6);
    const pos = insertMath(editor, "inlineMath");
    expect(pos).not.toBeNull();
    expect(latexOf(editor)).toEqual([""]);
    editor.destroy();
  });

  test("a text selection becomes the inline source", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }],
    });
    editor.commands.setTextSelection({ from: 1, to: 6 });
    insertMath(editor, "inlineMath");
    expect(latexOf(editor)).toEqual(["Hello"]);
    editor.destroy();
  });

  test("a block formula splits the paragraph", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }],
    });
    editor.commands.setTextSelection(3);
    insertMath(editor, "blockMath");
    const json = editor.getJSON();
    expect(JSON.stringify(json)).toContain('"type":"blockMath"');
    expect(JSON.stringify(json)).toContain("He");
    expect(JSON.stringify(json)).toContain("llo");
    editor.destroy();
  });

  test("an empty paragraph becomes the block formula", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    insertMath(editor, "blockMath");
    expect(editor.getJSON().content?.map((node) => node.type)).toEqual(["blockMath", "paragraph"]);
    expect(storedJSON(editor).content?.[1]).toEqual({ type: "paragraph" });
    editor.destroy();
  });

  test("a block formula inside a list item follows the item's paragraph", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }] },
          ],
        },
      ],
    });
    editor.commands.setTextSelection(3);
    expect(insertMath(editor, "blockMath")).not.toBeNull();
    const json = JSON.stringify(editor.getJSON());
    expect(json).toContain('"type":"blockMath"');
    expect(json).toContain("Item");
    editor.destroy();
  });

  test("leaving stores the source, and an empty source keeps the formula", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const pos = insertMath(editor, "inlineMath");
    showPreview(editor.view, pos ?? 0, "a+b");
    commitMath(editor, "a+b", "after");
    expect(latexOf(editor)).toEqual(["a+b"]);
    editor.commands.undo();
    expect(latexOf(editor)).toEqual([""]);
    let found = -1;
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === "inlineMath") found = position;
    });
    showPreview(editor.view, found, "");
    commitMath(editor, "  ", "after");
    expect(latexOf(editor)).toEqual([""]);
    expect(editor.state.selection).not.toBeInstanceOf(NodeSelection);
    editor.destroy();
  });

  test("an empty block source keeps the block and can select it", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const pos = insertMath(editor, "blockMath");
    expect(pos).not.toBeNull();
    showPreview(editor.view, pos ?? 0, "a+b");
    commitMath(editor, "   ", "select");
    expect(latexOf(editor)).toEqual([""]);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection instanceof NodeSelection && editor.state.selection.node.type.name).toBe("blockMath");
    editor.destroy();
  });

  test("a sentence is added when nothing follows the formula", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "blockMath", attrs: { latex: "a" } }],
    });
    showPreview(editor.view, 0, "a+b");
    commitMath(editor, "a+b", "sentence");
    expect(latexOf(editor)).toEqual(["a+b"]);
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).type.name).toBe("paragraph");
    expect(editor.state.doc.child(1).attrs.opens).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(1));
    editor.destroy();
  });

  test("a sentence that already follows is not duplicated", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "a" } },
        { type: "paragraph", content: [{ type: "text", text: "where" }] },
      ],
    });
    showPreview(editor.view, 0, "a");
    commitMath(editor, "a", "sentence");
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).attrs.opens).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("where");
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    editor.destroy();
  });

  test("an empty paragraph that opens becomes the sentence", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "a" } },
        { type: "paragraph", attrs: { opens: true } },
      ],
    });
    showPreview(editor.view, 0, "a+b");
    commitMath(editor, "a+b", "sentence");
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).attrs.opens).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(1));
    editor.destroy();
  });

  test("a sentence is inserted before a paragraph that already opens", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "a" } },
        { type: "paragraph", attrs: { opens: true }, content: [{ type: "text", text: "Next." }] },
      ],
    });
    showPreview(editor.view, 0, "a+b");
    commitMath(editor, "a+b", "sentence");
    expect(latexOf(editor)).toEqual(["a+b"]);
    expect(editor.state.doc.childCount).toBe(3);
    expect(editor.state.doc.child(1).attrs.opens).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(editor.state.doc.child(2).attrs.opens).toBe(true);
    expect(editor.state.doc.child(2).textContent).toBe("Next.");
    expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(1));
    editor.destroy();
  });

  test("closing a block formula by selecting it selects that formula", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const pos = insertMath(editor, "blockMath");
    expect(pos).not.toBeNull();
    showPreview(editor.view, pos ?? 0, "a+b");
    commitMath(editor, "a+b", "select");
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection instanceof NodeSelection && editor.state.selection.node.type.name).toBe("blockMath");
    expect(latexOf(editor)).toEqual(["a+b"]);
    editor.destroy();
  });
});
