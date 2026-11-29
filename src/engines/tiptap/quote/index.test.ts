/**
 * A quotation is inserted from the slash menu where the caret's block allows one.
 * A place of inline content, and a schema without the node, do not offer it.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import type { DropdownEntry } from "../../../components/dropdown";
import { describe, expect, test } from "vitest";
import { defaultNotation } from "../../../notation/notation.ts";
import { deckExtensions } from "../deck/index.ts";
import { pageRows } from "../editor/rows.ts";
import type { InsertApi } from "../insert/index.tsx";
import { isGroup, isNamedItem } from "../insert/rank.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { insertBlockquote, quotationAllowed } from "./index.ts";

function editorWith(content: JSONContent, extensions = tiptapExtensions()) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions, content });
}

function caretIn(editor: Editor, type: string) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (node.type.name !== type) return;
    pos = position + node.nodeSize - 1;
    return false;
  });
  if (pos < 0) throw new Error(`No ${type}.`);
  editor.commands.setTextSelection(pos);
}

function caretAtText(editor: Editor, text: string) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (!node.isText || node.text !== text) return;
    pos = position + text.length;
    return false;
  });
  if (pos < 0) throw new Error(`No ${text}.`);
  editor.commands.setTextSelection(pos);
}

const api: InsertApi = {
  closeSlash() {},
  closeField() {},
  chooseMath() {},
  suppressSlashFocus() {},
  closeReference() {},
};

function labelsOf(editor: Editor, needle = ""): string[] {
  const found: string[] = [];
  const visit = (entries: readonly DropdownEntry[]) => {
    for (const entry of entries) {
      if (isNamedItem(entry)) found.push(entry.label);
      if (isGroup(entry)) visit(entry.items);
    }
  };
  visit(pageRows(needle, api, () => editor, () => defaultNotation()));
  return found;
}

function quotationRow(editor: Editor) {
  const entries = pageRows("", api, () => editor, () => defaultNotation());
  const row = entries.find((entry) => isNamedItem(entry) && entry.label === "Quotation");
  if (!row || !isNamedItem(row) || !row.onSelect) throw new Error("No quotation row.");
  return row;
}

describe("quotationAllowed", () => {
  test("allows a quotation on the page, in a statement, in an environment, in a list, in a quotation, and in a table", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Page" }] },
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Name" }] },
            { type: "paragraph", content: [{ type: "text", text: "Body" }] },
            {
              type: "bulletList",
              content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }] }],
            },
          ],
        },
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [
            { type: "environmentHead", content: [{ type: "text", text: "Proof" }] },
            { type: "paragraph", content: [{ type: "text", text: "Done" }] },
          ],
        },
        { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted" }] }] },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  attrs: { colspan: 1, rowspan: 1, colwidth: null, align: null },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Cell" }] }],
                },
              ],
            },
          ],
        },
        {
          type: "figure",
          attrs: { form: "builtin", kind: "circle", src: "" },
          content: [{ type: "figcaption", content: [{ type: "text", text: "Caption" }] }],
        },
      ],
    });
    for (const text of ["Page", "Body", "Item", "Done", "Quoted", "Cell"]) {
      caretAtText(editor, text);
      expect(quotationAllowed(editor.state), text).toBe(true);
      expect(labelsOf(editor), text).toContain("Quotation");
    }

    caretAtText(editor, "Name");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.parent.textContent).toBe("Body");

    caretAtText(editor, "Proof");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.parent.textContent).toBe("Done");

    caretAtText(editor, "Caption");
    expect(quotationAllowed(editor.state)).toBe(false);
    expect(labelsOf(editor)).not.toContain("Quotation");
    editor.destroy();
  });

  test("a deck has no quotation", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Deck" }] }] }, deckExtensions());
    caretIn(editor, "paragraph");
    expect(quotationAllowed(editor.state)).toBe(false);
    expect(labelsOf(editor)).not.toContain("Quotation");
    editor.destroy();
  });

  test("a search that does not name the quotation omits the row", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    expect(labelsOf(editor, "quo")).toContain("Quotation");
    expect(labelsOf(editor, "block")).not.toContain("Quotation");
    editor.destroy();
  });
});

describe("insertBlockquote", () => {
  test("replaces a slash and leaves the caret in the quotation", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Before \\" }] }] });
    caretIn(editor, "paragraph");
    quotationRow(editor).onSelect?.();
    /* The editor keeps an empty paragraph after a block that ends the page. */
    expect(editor.getJSON().content?.map((node) => node.type)).toEqual(["paragraph", "blockquote", "paragraph"]);
    expect(editor.getJSON().content?.[0]).toMatchObject({ content: [{ type: "text", text: "Before " }] });
    expect(editor.getJSON().content?.[2]?.content).toBeUndefined();
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.node(-1).type.name).toBe("blockquote");
    expect(editor.state.doc.textContent).not.toContain("\\");
    editor.destroy();
  });

  test("replaces an empty slash with the quotation", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "\\" }] }] });
    caretIn(editor, "paragraph");
    expect(insertBlockquote(editor, { from: 1, to: 2 })).not.toBeNull();
    expect(editor.getJSON().content?.map((node) => node.type)).toEqual(["blockquote", "paragraph"]);
    expect(editor.getJSON().content?.[0]).toMatchObject({ content: [{ type: "paragraph" }] });
    expect(editor.state.selection.$from.node(-1).type.name).toBe("blockquote");
    editor.destroy();
  });

  test("inserts a quotation in a statement body and in a list item", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [
            { type: "statementName" },
            { type: "paragraph", content: [{ type: "text", text: "Let \\" }] },
            {
              type: "bulletList",
              content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Item \\" }] }] }],
            },
          ],
        },
      ],
    });
    caretAtText(editor, "Let \\");
    expect(insertBlockquote(editor, { from: editor.state.selection.from - 1, to: editor.state.selection.from })).not.toBeNull();
    const statement = editor.getJSON().content?.[0];
    expect(statement?.content?.map((node) => node.type)).toEqual(["statementName", "paragraph", "blockquote", "bulletList"]);

    caretAtText(editor, "Item \\");
    expect(insertBlockquote(editor, { from: editor.state.selection.from - 1, to: editor.state.selection.from })).not.toBeNull();
    const bullet = editor.getJSON().content?.[0]?.content?.find((node) => node.type === "bulletList") as JSONContent | undefined;
    expect(bullet?.content?.[0]?.content?.map((node) => node.type)).toEqual(["paragraph", "blockquote"]);
    editor.destroy();
  });

  test("does not insert a quotation in a name", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Name \\" }] },
            { type: "paragraph" },
          ],
        },
      ],
    });
    let slash = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "Name \\") slash = pos + node.text.length;
    });
    const before = editor.getJSON();
    expect(insertBlockquote(editor, { from: slash - 1, to: slash })).toBeNull();
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
  });
});

function press(editor: Editor, key: string): boolean {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  return editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, event)) === true;
}

describe("quotation keys", () => {
  test("Enter in the last paragraph stays, and Enter on the empty paragraph leaves", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted" }] }] }],
    });
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("blockquote");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).not.toBe("blockquote");
    expect(editor.state.doc.child(0).type.name).toBe("blockquote");
    expect(editor.state.doc.child(0).textContent).toBe("Quoted");
    expect(editor.state.doc.child(1).type.name).toBe("paragraph");
    editor.commands.undo();
    expect(editor.state.selection.$from.node(-1).type.name).toBe("blockquote");
    editor.destroy();
  });

  test("the only paragraph stays, and a quotation inside a statement leaves only the quotation", () => {
    const alone = editorWith({ type: "doc", content: [{ type: "blockquote", content: [{ type: "paragraph" }] }] });
    caretIn(alone, "paragraph");
    expect(press(alone, "Enter")).toBe(true);
    expect(alone.state.doc.child(0).childCount).toBe(1);
    expect(alone.state.selection.$from.depth).toBe(1);
    alone.destroy();

    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [
            { type: "statementName" },
            { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted" }] }] },
          ],
        },
      ],
    });
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("blockquote");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("statement");
    const statement = editor.state.doc.child(0);
    expect(statement.child(1).type.name).toBe("blockquote");
    expect(statement.child(1).textContent).toBe("Quoted");
    expect(statement.child(2).type.name).toBe("paragraph");
    expect(statement.childCount).toBe(3);
    editor.destroy();
  });

  test("Enter on an empty paragraph that is not last stays in the quotation", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [{ type: "paragraph" }, { type: "paragraph", content: [{ type: "text", text: "End" }] }],
        },
      ],
    });
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.doc.child(0).type.name).toBe("blockquote");
    expect(editor.state.doc.child(0).childCount).toBe(3);
    expect(editor.state.doc.child(0).textContent).toBe("End");
    expect(editor.state.selection.$from.node(-1).type.name).toBe("blockquote");
    editor.destroy();
  });
});
