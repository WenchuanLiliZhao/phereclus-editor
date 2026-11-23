/**
 * The slash and the at sign that open a menu.
 */

import { describe, expect, test } from "vitest";
import { atRange, slashRange } from "./triggers.ts";

import { editorWith } from "../math/testing.ts";

describe("menu marks", () => {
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
});
