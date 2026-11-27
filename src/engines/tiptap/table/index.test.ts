/**
 * A table is inserted from the slash menu, and its cells can be merged.
 * Tab at the last cell appends a row. Delete row never removes the last row.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { DOMParser, type Node as ProseNode } from "@tiptap/pm/model";
import { CellSelection } from "@tiptap/pm/tables";
import type { DropdownEntry } from "../../../components/dropdown";
import { describe, expect, test } from "vitest";
import { checkDoc } from "../../../document/check.ts";
import type { DocNode } from "../../../document/node.ts";
import { defaultNotation } from "../../../notation/notation.ts";
import { pageRows } from "../editor/rows.ts";
import type { InsertApi } from "../insert/index.tsx";
import { isGroup, isNamedItem } from "../insert/rank.ts";
import { storedJSON, tiptapExtensions } from "../schema/index.ts";
import { runTableAction, tableActionEnabled, tableAllowed } from "./index.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content });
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

function cellPositions(doc: ProseNode): number[] {
  const found: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") return;
    found.push(pos);
    return false;
  });
  return found;
}

function selectCells(editor: Editor, anchor: number, head = anchor) {
  editor.view.dispatch(editor.state.tr.setSelection(CellSelection.create(editor.state.doc, anchor, head)));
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

function tableRow(editor: Editor) {
  const entries = pageRows("", api, () => editor, () => defaultNotation());
  const row = entries.find((entry) => isNamedItem(entry) && entry.label === "Table");
  if (!row || !isNamedItem(row) || !row.onSelect) throw new Error("No table row.");
  return row;
}

function paragraph(text?: string): JSONContent {
  return text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" };
}

function cell(type: "tableCell" | "tableHeader", text?: string, attrs?: Record<string, unknown>): JSONContent {
  return { type, attrs, content: [paragraph(text)] };
}

describe("tableAllowed", () => {
  test("offers a table where a quotation may stand, and omits it from a name, a head, and a caption", () => {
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
          content: [{ type: "tableRow", content: [cell("tableCell", "Cell")] }],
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
      expect(tableAllowed(editor.state), text).toBe(true);
      expect(labelsOf(editor), text).toContain("Table");
    }
    for (const text of ["Name", "Proof", "Caption"]) {
      caretAtText(editor, text);
      expect(tableAllowed(editor.state), text).toBe(false);
      expect(labelsOf(editor), text).not.toContain("Table");
    }
    editor.destroy();
  });

  test("a search that does not name the table omits the row", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    expect(labelsOf(editor, "tab")).toContain("Table");
    expect(labelsOf(editor, "block")).not.toContain("Table");
    editor.destroy();
  });
});

describe("insertTable", () => {
  test("replaces a slash with three columns and a header row, and leaves the caret in the first cell", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Before \\" }] }] });
    caretAtText(editor, "Before \\");
    tableRow(editor).onSelect?.();
    const table = storedJSON(editor).content?.find((node) => node.type === "table");
    expect(table?.content).toHaveLength(3);
    expect(table?.content?.[0]?.content?.map((node) => node.type)).toEqual(["tableHeader", "tableHeader", "tableHeader"]);
    expect(table?.content?.[1]?.content?.map((node) => node.type)).toEqual(["tableCell", "tableCell", "tableCell"]);
    expect(table?.content?.[2]?.content?.every((node) => node.type === "tableCell")).toBe(true);
    for (const row of table?.content ?? []) {
      for (const entry of row.content ?? []) expect(entry.content).toEqual([{ type: "paragraph" }]);
    }
    expect(storedJSON(editor).content?.find((node) => node.type === "table")?.content?.[0]?.content?.[0]?.attrs).toBeUndefined();
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.node(-1).type.name).toBe("tableHeader");
    expect(editor.state.doc.textContent).not.toContain("\\");
    const headers = editor.view.dom.querySelectorAll("th");
    expect(headers.length).toBeGreaterThan(0);
    expect(headers[0]?.getAttribute("scope")).toBe("col");
    editor.destroy();
  });
});

describe("table keys", () => {
  test("Tab in the last cell appends a row, and Shift-Tab in the first cell does not", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "\\" }] }] });
    caretAtText(editor, "\\");
    tableRow(editor).onSelect?.();
    expect(editor.commands.keyboardShortcut("Shift-Tab")).toBe(true);
    expect(editor.getJSON().content?.find((node) => node.type === "table")?.content).toHaveLength(3);
    const cells = cellPositions(editor.state.doc);
    const last = cells[cells.length - 1];
    if (last === undefined) throw new Error("No cell.");
    editor.commands.setTextSelection(last + 2);
    expect(editor.commands.keyboardShortcut("Tab")).toBe(true);
    const rows = storedJSON(editor).content?.find((node) => node.type === "table")?.content;
    expect(rows).toHaveLength(4);
    expect(rows?.[3]?.content?.[0]?.type).toBe("tableCell");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.node(-1).type.name).toBe("tableCell");
    editor.destroy();
  });

  test("Enter stays in the cell, and Shift-Enter breaks the line", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "table", content: [{ type: "tableRow", content: [cell("tableCell", "Line")] }] }],
    });
    caretAtText(editor, "Line");
    expect(editor.commands.keyboardShortcut("Enter")).toBe(true);
    const stored = storedJSON(editor).content?.[0]?.content?.[0]?.content?.[0];
    expect(stored?.content).toHaveLength(2);
    expect(storedJSON(editor).content?.[0]?.content).toHaveLength(1);
    editor.commands.setTextSelection(editor.state.selection.from);
    expect(editor.commands.keyboardShortcut("Shift-Enter")).toBe(true);
    expect(JSON.stringify(storedJSON(editor))).toContain("hardBreak");
    editor.destroy();
  });
});

describe("table commands", () => {
  test("merges a rectangle, keeps the text in reading order, and splits it back into empty cells", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [cell("tableHeader", "A"), cell("tableHeader"), cell("tableHeader", "B")],
            },
          ],
        },
      ],
    });
    const cells = cellPositions(editor.state.doc);
    const first = cells[0];
    const last = cells[2];
    if (first === undefined || last === undefined) throw new Error("No cell.");
    selectCells(editor, first, last);
    expect(tableActionEnabled(editor.state, "merge")).toBe(true);
    expect(tableActionEnabled(editor.state, "split")).toBe(false);
    expect(tableActionEnabled(editor.state, "delete-row")).toBe(false);
    expect(runTableAction(editor, "merge")).toBe(true);
    const merged = storedJSON(editor).content?.[0]?.content?.[0]?.content?.[0];
    expect(merged?.type).toBe("tableHeader");
    expect(merged?.attrs?.colspan).toBe(3);
    expect(merged?.attrs?.rowspan).toBeUndefined();
    expect(merged?.content?.map((node) => node.content?.[0]?.text)).toEqual(["A", "B"]);
    expect(checkDoc(storedJSON(editor) as DocNode)).toBeNull();
    expect(runTableAction(editor, "split")).toBe(true);
    const row = storedJSON(editor).content?.[0]?.content?.[0]?.content;
    expect(row).toHaveLength(3);
    expect(row?.[0]?.content?.map((node) => node.content?.[0]?.text)).toEqual(["A", "B"]);
    expect(row?.[1]?.content).toEqual([{ type: "paragraph" }]);
    expect(row?.[2]?.content).toEqual([{ type: "paragraph" }]);
    expect(row?.every((node) => node.type === "tableHeader")).toBe(true);
    editor.destroy();
  });

  test("a new column through a span grows it, and a new row through a span grows it", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            { type: "tableRow", content: [cell("tableHeader", "H", { colspan: 3, rowspan: 1 })] },
            { type: "tableRow", content: [cell("tableCell", "a"), cell("tableCell", "b"), cell("tableCell", "c")] },
            {
              type: "tableRow",
              content: [cell("tableCell", "Side", { colspan: 1, rowspan: 2 }), cell("tableCell", "d"), cell("tableCell", "e")],
            },
            { type: "tableRow", content: [cell("tableCell", "f"), cell("tableCell", "g")] },
          ],
        },
      ],
    });
    caretAtText(editor, "b");
    expect(runTableAction(editor, "column-left")).toBe(true);
    const header = editor.state.doc.nodeAt(cellPositions(editor.state.doc)[0] ?? -1);
    expect(header?.attrs.colspan).toBe(4);
    caretAtText(editor, "f");
    expect(runTableAction(editor, "row-above")).toBe(true);
    const side = cellPositions(editor.state.doc)
      .map((pos) => editor.state.doc.nodeAt(pos))
      .find((node) => node?.textContent === "Side");
    expect(side?.attrs.rowspan).toBe(3);
    editor.destroy();
  });

  test("delete acts on the rows and the columns of the selection, and never empties the table", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "\\" }] }] });
    caretAtText(editor, "\\");
    tableRow(editor).onSelect?.();
    const cells = cellPositions(editor.state.doc);
    const middle = cells[4];
    if (middle === undefined) throw new Error("No cell.");
    editor.commands.setTextSelection(middle + 2);
    expect(tableActionEnabled(editor.state, "delete-row")).toBe(true);
    expect(tableActionEnabled(editor.state, "delete-column")).toBe(true);
    expect(runTableAction(editor, "delete-row")).toBe(true);
    const table = () => editor.state.doc.firstChild;
    expect(table()?.childCount).toBe(2);
    expect(runTableAction(editor, "delete-column")).toBe(true);
    expect(table()?.firstChild?.childCount).toBe(2);
    const rest = cellPositions(editor.state.doc);
    const first = rest[0];
    const last = rest[rest.length - 1];
    if (first === undefined || last === undefined) throw new Error("No table.");
    selectCells(editor, first, last);
    expect(tableActionEnabled(editor.state, "delete-row")).toBe(false);
    expect(tableActionEnabled(editor.state, "delete-column")).toBe(false);
    expect(runTableAction(editor, "delete-row")).toBe(false);
    expect(tableActionEnabled(editor.state, "delete-table")).toBe(true);
    expect(editor.commands.keyboardShortcut("Backspace")).toBe(true);
    expect(editor.getJSON().content?.some((node) => node.type === "table")).toBe(false);
    editor.destroy();
  });

  test("a head of two rows draws a rule under each group, and its foot under the head", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        paragraph("Before"),
        {
          type: "table",
          content: [
            { type: "tableRow", content: [cell("tableHeader", "Group", { colspan: 2 }), cell("tableHeader", "Alone", { rowspan: 2 })] },
            { type: "tableRow", content: [cell("tableHeader", "x"), cell("tableHeader", "y")] },
            { type: "tableRow", content: [cell("tableCell", "1"), cell("tableCell", "2"), cell("tableCell", "3")] },
          ],
        },
      ],
    });
    caretAtText(editor, "Before");
    const headers = Array.from(editor.view.dom.querySelectorAll("th"));
    expect(headers.map((node) => node.getAttribute("scope"))).toEqual(["col", "col", "col", "col"]);
    expect(headers.map((node) => node.getAttribute("data-rule"))).toEqual(["group", "head", "head", "head"]);
    const body = Array.from(editor.view.dom.querySelectorAll("td"));
    expect(body[0]?.hasAttribute("data-start")).toBe(true);
    expect(body[2]?.hasAttribute("data-end")).toBe(true);
    expect(body.every((node) => node.hasAttribute("data-last"))).toBe(true);
    const wrapper = editor.view.dom.querySelector(".tableWrapper");
    expect(wrapper?.hasAttribute("data-editing")).toBe(false);
    caretAtText(editor, "2");
    expect(editor.view.dom.querySelector(".tableWrapper")?.hasAttribute("data-editing")).toBe(true);
    editor.destroy();
  });

  test("a cell under a span is marked by its column, not by its place in the row", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            { type: "tableRow", content: [cell("tableCell", "Side", { rowspan: 2 }), cell("tableCell", "a")] },
            { type: "tableRow", content: [cell("tableCell", "b")] },
          ],
        },
      ],
    });
    const cells = Array.from(editor.view.dom.querySelectorAll("td"));
    const b = cells.find((node) => node.textContent === "b");
    expect(b?.hasAttribute("data-start")).toBe(false);
    expect(b?.hasAttribute("data-end")).toBe(true);
    editor.destroy();
  });

  test("a paste keeps a span and a header that is not in the first row", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const holder = document.createElement("div");
    holder.innerHTML = "<table><tr><td>A</td><td>B</td></tr><tr><th rowspan=\"2\">Side</th><td>C</td></tr><tr><td colspan=\"1\">D</td></tr></table>";
    const parsed = DOMParser.fromSchema(editor.schema).parse(holder);
    editor.view.dispatch(editor.state.tr.replaceWith(0, editor.state.doc.content.size, parsed.content));
    const rows = storedJSON(editor).content?.[0]?.content;
    expect(rows?.[1]?.content?.[0]).toMatchObject({ type: "tableHeader", attrs: { rowspan: 2 } });
    expect(rows?.[2]?.content).toHaveLength(1);
    expect(checkDoc(storedJSON(editor) as DocNode)).toBeNull();
    const side = editor.view.dom.querySelectorAll("th");
    expect(side[0]?.getAttribute("scope")).toBe("row");
    editor.destroy();
  });
});
