/**
 * Insertion and preview of a formula.
 * The preview changes the drawing and leaves the stored document alone.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";
import { handleEditorKey } from "./keys.ts";
import { atRange, commitMath, insertMath, latexRenders, showPreview, slashRange } from "./math.ts";
import { storedJSON } from "./stored.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content });
  return editor;
}

function press(editor: Editor, key: string) {
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}

function caretAtParagraphAfterFormula(editor: Editor) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (node.type.name !== "blockMath") return;
    const next = editor.state.doc.nodeAt(position + node.nodeSize);
    if (next?.type.name === "paragraph") pos = position + node.nodeSize + 1;
    return false;
  });
  editor.commands.setTextSelection(pos);
}

function latexOf(editor: Editor): string[] {
  const found: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "inlineMath" || node.type.name === "blockMath") {
      found.push(typeof node.attrs.latex === "string" ? node.attrs.latex : "");
    }
  });
  return found;
}

describe("math", () => {
  test("an empty string renders and a broken command does not", () => {
    expect(latexRenders("", false)).toBe(true);
    expect(latexRenders("x^2", false)).toBe(true);
    expect(latexRenders("\\frac{a}{b}", false)).toBe(true);
    expect(latexRenders("\\", false)).toBe(false);
    expect(latexRenders("\\nope", false)).toBe(false);
  });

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

  test("a preview redraws and does not change the document or the undo stack", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const pos = insertMath(editor, "inlineMath");
    expect(pos).not.toBeNull();
    const before = JSON.stringify(editor.getJSON());
    showPreview(editor.view, pos ?? 0, "x^2");
    expect(JSON.stringify(editor.getJSON())).toBe(before);
    expect(editor.view.dom.querySelector("mjx-container")).not.toBeNull();
    expect(document.getElementById("MJX-CHTML-styles")?.textContent ?? "").toContain("MJX-GB-I");
    expect(editor.view.dom.querySelector("[data-empty]")).toBeNull();
    editor.commands.undo();
    expect(latexOf(editor)).toEqual([]);
    editor.destroy();
  });

  test("a slash at the end of a paragraph is a menu range", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See /" }] }],
    });
    editor.commands.setTextSelection(6);
    expect(slashRange(editor.state)).toEqual({ from: 5, to: 6 });
    editor.destroy();
  });

  test("an at sign at the start of a paragraph, or after a space, is a menu range", () => {
    const alone = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "@" }] }],
    });
    alone.commands.setTextSelection(2);
    expect(atRange(alone.state)).toEqual({ from: 1, to: 2 });
    alone.destroy();

    const letter = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "a@" }] }],
    });
    letter.commands.setTextSelection(3);
    expect(atRange(letter.state)).toBeNull();
    letter.destroy();

    const spaced = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See @" }] }],
    });
    spaced.commands.setTextSelection(6);
    expect(atRange(spaced.state)).toEqual({ from: 5, to: 6 });
    spaced.commands.setTextSelection(5);
    expect(atRange(spaced.state)).toBeNull();
    spaced.destroy();
  });

  test("an at sign in a code block, on a code mark, or in a statement name is not a menu range", () => {
    const code = editorWith({
      type: "doc",
      content: [{ type: "codeBlock", content: [{ type: "text", text: "@" }] }],
    });
    code.commands.setTextSelection(2);
    expect(atRange(code.state)).toBeNull();
    code.destroy();

    const mark = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "@", marks: [{ type: "code" }] }] }],
    });
    mark.commands.setTextSelection(2);
    expect(atRange(mark.state)).toBeNull();
    mark.destroy();

    const named = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [
            { type: "statementName", content: [{ type: "text", text: "@" }] },
            { type: "paragraph" },
          ],
        },
      ],
    });
    let end = 1;
    named.state.doc.descendants((node, pos) => {
      if (node.type.name === "statementName") end = pos + node.nodeSize - 1;
    });
    named.commands.setTextSelection(end);
    expect(atRange(named.state)).toBeNull();
    named.destroy();
  });

  test("an at sign after a formula is not a menu range, and a slash after a formula is only the slash", () => {
    const at = editorWith({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "inlineMath", attrs: { latex: "x" } }, { type: "text", text: "@" }],
        },
      ],
    });
    let atEnd = 1;
    at.state.doc.descendants((node, pos) => {
      if (node.type.name === "paragraph") atEnd = pos + node.nodeSize - 1;
    });
    at.commands.setTextSelection(atEnd);
    expect(atRange(at.state)).toBeNull();
    at.destroy();

    const slash = editorWith({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "inlineMath", attrs: { latex: "x" } }, { type: "text", text: "/" }],
        },
      ],
    });
    let formulaEnd = -1;
    let slashEnd = 1;
    slash.state.doc.descendants((node, pos) => {
      if (node.type.name === "inlineMath") formulaEnd = pos + node.nodeSize;
      if (node.type.name === "paragraph") slashEnd = pos + node.nodeSize - 1;
    });
    slash.commands.setTextSelection(slashEnd);
    expect(slashRange(slash.state)).toEqual({ from: formulaEnd, to: slashEnd });
    const range = slashRange(slash.state);
    if (range) slash.view.dispatch(slash.state.tr.delete(range.from, range.to));
    const names: string[] = [];
    slash.state.doc.descendants((node) => {
      if (node.type.name === "inlineMath") names.push(node.type.name);
    });
    expect(names).toEqual(["inlineMath"]);
    expect(slash.state.doc.textContent).not.toContain("/");
    slash.destroy();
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

  test("ArrowDown on a selected formula that ends its container makes a continuation", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [{ type: "statementName" }, { type: "blockMath", attrs: { latex: "x" } }],
        },
        { type: "paragraph" },
      ],
    });
    let formula = -1;
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === "blockMath") formula = position;
    });
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, formula)));
    press(editor, "ArrowDown");
    const at = editor.state.selection.$from;
    expect(at.parent.type.name).toBe("paragraph");
    expect(at.parent.attrs.opens).toBe(false);
    expect(at.node(at.depth - 1).type.name).toBe("statement");
    editor.destroy();
  });

  test("ArrowDown on a selected formula with a block after it adds nothing", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "x" } },
        { type: "paragraph", content: [{ type: "text", text: "after" }] },
      ],
    });
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    press(editor, "ArrowDown");
    expect(editor.state.doc.childCount).toBe(2);
    editor.destroy();
  });

  test("opens round-trips through getJSON and setContent", () => {
    const stored = {
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "a" } },
        { type: "paragraph", attrs: { opens: true }, content: [{ type: "text", text: "where" }] },
      ],
    };
    const editor = editorWith(stored);
    const json = editor.getJSON();
    expect(json.content?.[1]).toMatchObject({
      type: "paragraph",
      attrs: { opens: true },
      content: [{ type: "text", text: "where" }],
    });
    expect(storedJSON(editor).content?.[1]).toMatchObject({
      type: "paragraph",
      attrs: { opens: true },
      content: [{ type: "text", text: "where" }],
    });
    expect(editor.getHTML()).toContain('data-opens="true"');
    editor.commands.setContent(json);
    expect(editor.state.doc.child(1).attrs.opens).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("where");

    editor.commands.setContent({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Plain" }] }],
    });
    expect(editor.state.doc.firstChild?.attrs.opens).toBe(false);
    expect(storedJSON(editor).content?.[0]).toEqual({ type: "paragraph", content: [{ type: "text", text: "Plain" }] });
    expect(editor.getHTML()).not.toContain("data-opens");
    editor.commands.setContent('<p data-opens="true">where</p>');
    expect(editor.state.doc.firstChild?.attrs.opens).toBe(true);
    expect(editor.getJSON().content?.[0]?.attrs?.opens).toBe(true);
    editor.destroy();
  });

  const written = {
    type: "doc",
    content: [
      { type: "blockMath", attrs: { latex: "a+b" } },
      { type: "paragraph", content: [{ type: "text", text: "where x is real" }] },
    ],
  };

  test("Enter at the start of a written continuation opens a new paragraph", () => {
    const editor = editorWith(written);
    caretAtParagraphAfterFormula(editor);
    press(editor, "Enter");
    const paragraph = editor.state.doc.child(1);
    expect(editor.state.doc.childCount).toBe(2);
    expect(paragraph.attrs.opens).toBe(true);
    expect(paragraph.textContent).toBe("where x is real");
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    editor.destroy();
  });

  test("Backspace at the start of a written new paragraph returns a continuation", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "a+b" } },
        { type: "paragraph", attrs: { opens: true }, content: [{ type: "text", text: "where x is real" }] },
      ],
    });
    caretAtParagraphAfterFormula(editor);
    press(editor, "Backspace");
    const paragraph = editor.state.doc.child(1);
    expect(paragraph.attrs.opens).toBe(false);
    expect(paragraph.textContent).toBe("where x is real");
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    expect(editor.state.selection).not.toBeInstanceOf(NodeSelection);
    expect(editor.state.doc.child(0).type.name).toBe("blockMath");
    editor.destroy();
  });

  test("Backspace at the start of a written continuation selects the formula, and another deletes it", () => {
    const editor = editorWith(written);
    caretAtParagraphAfterFormula(editor);
    press(editor, "Backspace");
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect((editor.state.selection as NodeSelection).node.type.name).toBe("blockMath");
    expect(editor.state.doc.textContent).toBe("where x is real");
    expect(latexOf(editor)).toEqual(["a+b"]);
    press(editor, "Backspace");
    expect(latexOf(editor)).toEqual([]);
    expect(editor.state.doc.textContent).toBe("where x is real");
    editor.destroy();
  });

  test("Backspace on an empty continuation selects the formula, and another deletes it", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "blockMath", attrs: { latex: "a+b" } }, { type: "paragraph" }],
    });
    caretAtParagraphAfterFormula(editor);
    press(editor, "Backspace");
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect((editor.state.selection as NodeSelection).node.type.name).toBe("blockMath");
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(latexOf(editor)).toEqual(["a+b"]);
    press(editor, "Backspace");
    expect(latexOf(editor)).toEqual([]);
    expect(editor.state.doc.textContent).toBe("");
    editor.destroy();
  });

  test("Backspace on a selected formula deletes it", () => {
    const editor = editorWith(written);
    editor.commands.setNodeSelection(0);
    const event = new KeyboardEvent("keydown", { key: "Backspace", cancelable: true });
    expect(handleEditorKey(editor, event, { mention: false })).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(latexOf(editor)).toEqual([]);
    expect(editor.state.doc.textContent).toBe("where x is real");
    editor.destroy();
  });

  test("opening a paragraph is one undo step and leaves the text typed before it", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "blockMath", attrs: { latex: "a+b" } },
        { type: "paragraph", content: [{ type: "text", text: "where x is rea" }] },
      ],
    });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.commands.insertContent("l");
    caretAtParagraphAfterFormula(editor);
    press(editor, "Enter");
    expect(editor.state.doc.child(1).attrs.opens).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("where x is real");
    editor.commands.undo();
    expect(editor.state.doc.child(1).attrs.opens).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("where x is real");
    editor.commands.undo();
    expect(editor.state.doc.child(1).textContent).toBe("where x is rea");
    editor.destroy();
  });

  test("Enter, Enter at a written continuation is reversed by Backspace, Backspace", () => {
    const editor = editorWith(written);
    caretAtParagraphAfterFormula(editor);
    press(editor, "Enter");
    press(editor, "Enter");
    expect(editor.state.doc.childCount).toBe(3);
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(editor.state.doc.child(1).attrs.opens).toBe(true);
    expect(editor.state.doc.child(2).textContent).toBe("where x is real");
    expect(editor.state.doc.child(2).attrs.opens).toBe(true);
    expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(2));
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    press(editor, "Backspace");
    expect(editor.state.doc.child(0).type.name).toBe("blockMath");
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).attrs.opens).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("where x is real");
    press(editor, "Backspace");
    expect(editor.state.doc.child(0).type.name).toBe("blockMath");
    expect(editor.state.doc.child(1).attrs.opens).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("where x is real");
    editor.destroy();
  });

  test("Enter on an empty continuation opens a new paragraph", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "blockMath", attrs: { latex: "a" } }, { type: "paragraph" }],
    });
    caretAtParagraphAfterFormula(editor);
    press(editor, "Enter");
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).type.name).toBe("paragraph");
    expect(editor.state.doc.child(1).attrs.opens).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("");
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    editor.destroy();
  });

  test("a formula that splits text on both sides leaves a continuation on the right", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", attrs: { opens: true }, content: [{ type: "text", text: "Hello" }] }],
    });
    editor.commands.setTextSelection(3);
    insertMath(editor, "blockMath");
    const content = storedJSON(editor).content ?? [];
    expect(content.map((node) => node.type)).toEqual(["paragraph", "blockMath", "paragraph"]);
    expect(content[0]).toMatchObject({ attrs: { opens: true }, content: [{ type: "text", text: "He" }] });
    expect(content[2]).toEqual({ type: "paragraph", content: [{ type: "text", text: "llo" }] });
    editor.destroy();
  });

  test("a formula inserted after a selected node opens the paragraph that followed", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Left" }] },
        { type: "paragraph", content: [{ type: "text", text: "Right" }] },
      ],
    });
    editor.commands.setNodeSelection(0);
    expect(insertMath(editor, "blockMath")).not.toBeNull();
    const content = editor.getJSON().content ?? [];
    expect(content.map((node) => node.type)).toEqual(["paragraph", "blockMath", "paragraph"]);
    expect(content[0]).toMatchObject({ content: [{ type: "text", text: "Left" }] });
    expect(content[2]).toMatchObject({
      attrs: { opens: true },
      content: [{ type: "text", text: "Right" }],
    });
    editor.destroy();
  });

  test("the dollar rule leaves a following paragraph closed and a created paragraph closed", () => {
    const followed = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "$$$x^2$$" }] },
        { type: "paragraph", content: [{ type: "text", text: "After" }] },
      ],
    });
    followed.commands.setTextSelection(9);
    followed.view.someProp("handleTextInput", (handle) =>
      handle(followed.view, followed.state.selection.from, followed.state.selection.from, "$", () => followed.state.tr),
    );
    const followedContent = storedJSON(followed).content ?? [];
    expect(followedContent.map((node) => node.type)).toEqual(["blockMath", "paragraph"]);
    expect(followedContent[0]?.attrs?.latex).toBe("x^2");
    expect(followedContent[1]).toEqual({ type: "paragraph", content: [{ type: "text", text: "After" }] });
    followed.destroy();

    const alone = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "$$$x^2$$" }] }],
    });
    alone.commands.setTextSelection(9);
    alone.view.someProp("handleTextInput", (handle) =>
      handle(alone.view, alone.state.selection.from, alone.state.selection.from, "$", () => alone.state.tr),
    );
    const aloneContent = storedJSON(alone).content ?? [];
    expect(aloneContent.map((node) => node.type)).toEqual(["blockMath", "paragraph"]);
    expect(aloneContent[1]).toEqual({ type: "paragraph" });
    alone.destroy();
  });

  test("a drop of a block formula does not change opens", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Alpha" }] },
        { type: "blockMath", attrs: { latex: "a" } },
        { type: "paragraph", content: [{ type: "text", text: "where" }] },
        { type: "paragraph", content: [{ type: "text", text: "Beta" }] },
      ],
    });
    let formulaAt = -1;
    editor.state.doc.forEach((node, offset) => {
      if (node.type.name === "blockMath") formulaAt = offset;
    });
    const formula = editor.state.doc.nodeAt(formulaAt);
    const selected = NodeSelection.create(editor.state.doc, formulaAt);
    const tr = editor.state.tr;
    selected.replace(tr);
    tr.replaceRangeWith(tr.mapping.map(0), tr.mapping.map(0), formula!);
    editor.view.dispatch(tr);
    const content = storedJSON(editor).content ?? [];
    expect(content.map((node) => node.type)).toEqual(["blockMath", "paragraph", "paragraph", "paragraph"]);
    expect(content[1]).toEqual({ type: "paragraph", content: [{ type: "text", text: "Alpha" }] });
    expect(content[2]).toEqual({ type: "paragraph", content: [{ type: "text", text: "where" }] });
    expect(content[3]).toEqual({ type: "paragraph", content: [{ type: "text", text: "Beta" }] });
    editor.destroy();
  });

  test("a formula that replaces an empty paragraph opens the written paragraph that followed", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph" },
        { type: "paragraph", content: [{ type: "text", text: "Already" }] },
      ],
    });
    insertMath(editor, "blockMath");
    const content = editor.getJSON().content ?? [];
    expect(content.map((node) => node.type)).toEqual(["blockMath", "paragraph"]);
    expect(content[1]).toMatchObject({
      attrs: { opens: true },
      content: [{ type: "text", text: "Already" }],
    });
    editor.destroy();
  });
});
