/**
 * The backslash and the at sign that open a menu.
 */

import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { atRange, slashRange, typedChange } from "./triggers.ts";

import { editorWith } from "../math/testing.ts";

describe("menu marks", () => {
  test("a backslash at the end of a paragraph is a menu range", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See \\" }] }],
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

  test("an at sign after a formula is not a menu range, and a backslash after a formula is only the backslash", () => {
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
          content: [{ type: "inlineMath", attrs: { latex: "x" } }, { type: "text", text: "\\" }],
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
    expect(slash.state.doc.textContent).not.toContain("\\");
    slash.destroy();
  });

  test("a mark in the middle of a block is a menu range, and its range keeps the text after the caret", () => {
    const at = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See @ below" }] }],
    });
    at.commands.setTextSelection(6);
    expect(atRange(at.state)).toEqual({ from: 5, to: 6 });
    at.commands.setTextSelection(7);
    expect(atRange(at.state)).toBeNull();
    at.destroy();

    const slash = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See\\ below" }] }],
    });
    slash.commands.setTextSelection(5);
    const range = slashRange(slash.state);
    expect(range).toEqual({ from: 4, to: 5 });
    if (range) slash.view.dispatch(slash.state.tr.delete(range.from, range.to));
    expect(slash.state.doc.textContent).toBe("See below");
    slash.destroy();
  });

  test("a mark before an inline formula is a menu range, and its range keeps the formula", () => {
    const proof = (text: string) =>
      editorWith({
        type: "doc",
        content: [
          {
            type: "environment",
            attrs: { kind: "proof" },
            content: [
              { type: "environmentHead" },
              { type: "paragraph", content: [{ type: "text", text }, { type: "inlineMath", attrs: { latex: "x" } }] },
            ],
          },
        ],
      });
    const caretBeforeFormula = (editor: ReturnType<typeof editorWith>) => {
      let pos = -1;
      editor.state.doc.descendants((node, at) => {
        if (node.type.name === "inlineMath") pos = at;
      });
      editor.commands.setTextSelection(pos);
      return pos;
    };

    const at = proof("By induction @");
    const atEnd = caretBeforeFormula(at);
    const range = atRange(at.state);
    expect(range).toEqual({ from: atEnd - 1, to: atEnd });
    if (range) at.view.dispatch(at.state.tr.delete(range.from, range.to));
    const kept: string[] = [];
    at.state.doc.descendants((node) => {
      if (node.type.name === "inlineMath") kept.push(node.type.name);
    });
    expect(kept).toEqual(["inlineMath"]);
    at.destroy();

    const slash = proof("By induction \\");
    const slashEnd = caretBeforeFormula(slash);
    expect(slashRange(slash.state)).toEqual({ from: slashEnd - 1, to: slashEnd });
    slash.destroy();
  });

  test("typing opens a menu, and a paste, an undo, and a move of the caret do not", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See " }] }],
    });
    expect(typedChange(editor.state.tr.insertText("@", 5))).toBe(true);
    expect(typedChange(editor.state.tr.insertText("@", 5).setMeta("uiEvent", "paste"))).toBe(false);
    expect(typedChange(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)))).toBe(false);
    editor.view.dispatch(editor.state.tr.insertText("@", 5));
    let undone = false;
    editor.on("transaction", ({ transaction }) => {
      undone = !typedChange(transaction);
    });
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("See ");
    expect(undone).toBe(true);
    editor.destroy();
  });
});
