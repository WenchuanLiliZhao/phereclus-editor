/**
 * Insertion and preview of a formula.
 * The preview changes the drawing and leaves the stored document alone.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";
import { handleEditorKey } from "./keys.ts";
import { commitMath, insertMath, latexRenders, showPreview, slashRange } from "./math.ts";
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

  test("leaving with a source stores it, and leaving empty deletes the formula", () => {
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
    expect(latexOf(editor)).toEqual([]);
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
