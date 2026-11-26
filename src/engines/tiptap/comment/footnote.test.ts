/**
 * A footnote is an inline mark, numbered in reading order.
 * The text is stored on the node. A new footnote is not stored until it is written.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../../document/node.ts";
import { checkDoc } from "../../../document/check.ts";
import { addFootnote, footnoteAllowed, footnoteNumbers, footnoteText, writeFootnote } from "./footnote.ts";
import { collectNotes } from "./layout.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { storedJSON } from "../schema/stored.ts";

function mounted(content: DocNode | string) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: tiptapExtensions(),
    content: typeof content === "string" ? content : (content as JSONContent),
  });
  return { editor, element };
}

function release(editor: Editor, element: HTMLElement) {
  editor.destroy();
  element.remove();
}

function nodePos(editor: Editor, type: string, which = 0): number {
  let seen = 0;
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== type) return;
    if (seen === which) {
      found = pos;
      return false;
    }
    seen += 1;
  });
  if (found === null) throw new Error(`No ${type} at ${which}.`);
  return found;
}

const page: DocNode = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      attrs: { comments: ["Beside the block."] },
      content: [
        { type: "text", text: "Before " },
        { type: "footnote", attrs: { text: "The first note." } },
        { type: "text", text: " after." },
      ],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Later " },
        { type: "footnote", attrs: { text: "The second note." } },
      ],
    },
    {
      type: "statement",
      attrs: { kind: "theorem", id: "theorem0000000000000" },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Name" }] },
        { type: "paragraph", content: [{ type: "text", text: "Body" }] },
      ],
    },
    { type: "codeBlock", content: [{ type: "text", text: "x = 1" }] },
  ],
};

describe("footnote node", () => {
  test("numbers follow the reading, and a comment on the same block stays a comment", () => {
    const { editor, element } = mounted(page);
    const first = nodePos(editor, "footnote");
    const second = nodePos(editor, "footnote", 1);
    const numbers = footnoteNumbers(editor.state.doc, null);
    expect(numbers.get(first)).toBe(1);
    expect(numbers.get(second)).toBe(2);
    const notes = collectNotes(editor, null);
    expect(notes.filter((note) => note.kind === "footnote").map((note) => note.label)).toEqual(["1", "2"]);
    expect(notes.filter((note) => note.kind === "comment").map((note) => note.text)).toEqual(["Beside the block."]);
    expect(checkDoc(page)).toBeNull();
    expect(JSON.stringify(storedJSON(editor))).toContain('"type":"footnote"');
    expect(footnoteText(editor.state.doc.nodeAt(first))).toBe("The first note.");
    release(editor, element);
  });

  test("a new footnote is stored only once it is written, and an empty write removes it", () => {
    const { editor, element } = mounted(page);
    const body = nodePos(editor, "paragraph", 2) + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, body)));
    expect(footnoteAllowed(editor.state)).toBe(true);
    expect(addFootnote(editor)).toBe(true);
    expect(editor.state.doc.nodeAt(body)?.type.name).not.toBe("footnote");
    const pos = editor.state.selection.$to.pos;
    expect(writeFootnote(editor, pos, "  A remark.  ")).toBe(true);
    const stored = editor.state.doc.nodeAt(pos);
    expect(stored?.type.name).toBe("footnote");
    expect(footnoteText(stored)).toBe("A remark.");
    expect(writeFootnote(editor, pos, "A remark.")).toBe(false);
    expect(writeFootnote(editor, pos, "   ")).toBe(true);
    expect(editor.state.doc.nodeAt(pos)?.type.name).not.toBe("footnote");
    release(editor, element);
  });

  test("a name and a code block cannot hold a footnote", () => {
    const { editor, element } = mounted(page);
    const name = nodePos(editor, "statementName") + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, name)));
    expect(footnoteAllowed(editor.state)).toBe(false);
    expect(addFootnote(editor)).toBe(false);
    const code = nodePos(editor, "codeBlock") + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, code)));
    expect(footnoteAllowed(editor.state)).toBe(false);
    release(editor, element);
  });

  test("a draft takes the next number, between the marks already stored", () => {
    const { editor, element } = mounted(page);
    const first = nodePos(editor, "footnote");
    const between = first + editor.state.doc.nodeAt(first)!.nodeSize;
    const numbers = footnoteNumbers(editor.state.doc, between);
    expect(numbers.get(first)).toBe(1);
    expect(numbers.get(between)).toBe(2);
    expect(numbers.get(nodePos(editor, "footnote", 1))).toBe(3);
    const notes = collectNotes(editor, { kind: "footnote", pos: between, index: 0, mode: "source" });
    expect(notes.filter((note) => note.kind === "footnote").map((note) => note.label).sort()).toEqual(["1", "2", "3"]);
    release(editor, element);
  });
});
