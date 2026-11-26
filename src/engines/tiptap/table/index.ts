/**
 * A table in the reading.
 * The slash menu inserts one, and the cell menu changes its rows, its columns, and its spans.
 * A cell may cover more than one crossing. The commands keep the grid rectangular.
 * The decorations mark where each cell stands in the grid, so the drawing does not
 * read a column from the order of the cells in a row.
 */

import type { Editor } from "@tiptap/core";
import { Table, createTable } from "@tiptap/extension-table";
import { Fragment, type Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import {
  CellSelection,
  TableMap,
  addColumnAfter,
  addColumnBefore,
  addRow,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  goToNextCell,
  isInTable,
  mergeCells,
  selectedRect,
  splitCell,
} from "@tiptap/pm/tables";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { inlineFieldAt } from "../inline/index.ts";
import { placeBlock } from "../shared/place.ts";
import { holds } from "../shared/transaction.ts";

export type TableAction =
  | "row-above"
  | "row-below"
  | "column-left"
  | "column-right"
  | "delete-row"
  | "delete-column"
  | "merge"
  | "split"
  | "delete-table";

const commands: Record<TableAction, (state: EditorState, dispatch?: (tr: Transaction) => void) => boolean> = {
  "row-above": addRowBefore,
  "row-below": addRowAfter,
  "column-left": addColumnBefore,
  "column-right": addColumnAfter,
  "delete-row": deleteRow,
  "delete-column": deleteColumn,
  merge: mergeCells,
  split: splitCell,
  "delete-table": deleteTable,
};

function tableNode(schema: EditorState["schema"]): ProseNode | null {
  try {
    return createTable(schema, 3, 3, true);
  } catch {
    return null;
  }
}

function caretInFirstCell(tr: Transaction, pos: number): Transaction | null {
  const table = tr.doc.nodeAt(pos);
  const cell = table?.firstChild?.firstChild;
  if (!table || table.type.name !== "table" || cell?.type.name !== "tableHeader" || !cell.firstChild?.isTextblock) return null;
  return tr.setSelection(TextSelection.create(tr.doc, pos + 4));
}

/**
 * Whether the caret's block may hold a table.
 * The test is the same one a quotation uses: the parent can take the node
 * in place of the line, or after it.
 */
export function tableAllowed(state: EditorState): boolean {
  if (inlineFieldAt(state.selection.$from) !== null) return false;
  const node = tableNode(state.schema);
  if (!node) return false;
  const at = state.selection.$from;
  if (at.depth < 1) return false;
  const depth = at.depth - 1;
  const parent = at.node(depth);
  const index = at.index(depth);
  const fragment = Fragment.from(node);
  if (parent.canReplace(index, index + 1, fragment)) return true;
  return parent.canReplace(index + 1, index + 1, fragment);
}

/**
 * Insert a table and return its position.
 * The first row is a header. The caret stands in that row's first cell.
 */
export function insertTable(editor: Editor, range?: { from: number; to: number }): number | null {
  if (!tableAllowed(editor.state)) return null;
  const node = tableNode(editor.state.schema);
  if (!node) return null;
  const tr = placeBlock(editor.state, node, {
    range,
    insertAfter: (selection) => !(selection instanceof TextSelection),
    opens: false,
    land: caretInFirstCell,
  });
  if (!tr) return null;
  editor.view.dispatch(tr);
  const at = editor.state.selection.$from;
  if (at.parent.type.name !== "paragraph" || at.node(-1).type.name !== "tableHeader") return null;
  return at.before(-1);
}

function firstTextPos(doc: ProseNode, rowPos: number): number | null {
  const row = doc.nodeAt(rowPos);
  if (!row) return null;
  let found: number | null = null;
  row.descendants((node, pos) => {
    if (found !== null) return false;
    if (!node.isTextblock) return;
    found = rowPos + pos + 2;
    return false;
  });
  return found;
}

/** Tab moves to the next cell. In the last cell it appends a row and moves there. */
export function tabInTable(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch)) return true;
  const rect = selectedRect(state);
  let tr = addRow(state.tr, rect, rect.bottom);
  const table = tr.doc.nodeAt(rect.tableStart - 1);
  if (!table || table.type.name !== "table") return false;
  let rowPos = rect.tableStart;
  for (let index = 0; index < table.childCount - 1; index += 1) rowPos += table.child(index).nodeSize;
  const caret = firstTextPos(tr.doc, rowPos);
  if (caret !== null) tr = tr.setSelection(TextSelection.create(tr.doc, caret));
  if (!holds(tr)) return false;
  if (dispatch) dispatch(tr);
  return true;
}

/** Shift-Tab moves to the previous cell. In the first cell it changes nothing. */
export function shiftTabInTable(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
  if (!isInTable(state)) return false;
  if (goToNextCell(-1)(state, dispatch)) return true;
  return true;
}

/** The groups of the cell menu, in menu order. */
export const TABLE_MENU: readonly (readonly TableAction[])[] = [
  ["row-above", "row-below", "delete-row"],
  ["column-left", "column-right", "delete-column"],
  ["merge", "split"],
  ["delete-table"],
];

/**
 * Whether the selection can run one row of the cell menu.
 * Delete row and Delete column act on the rows or the columns the selection covers,
 * and they are refused when that would leave no row or no column.
 */
export function tableActionEnabled(state: EditorState, action: TableAction): boolean {
  if (!isInTable(state)) return false;
  const rect = selectedRect(state);
  switch (action) {
    case "delete-row":
      return rect.bottom - rect.top < rect.map.height;
    case "delete-column":
      return rect.right - rect.left < rect.map.width;
    case "merge":
      return mergeCells(state);
    case "split":
      return splitCell(state);
    default:
      return true;
  }
}

/** Run one row of the cell menu. */
export function runTableAction(editor: Editor, action: TableAction): boolean {
  if (!tableActionEnabled(editor.state, action)) return false;
  return commands[action](editor.state, (tr) => editor.view.dispatch(tr));
}

/**
 * The cell the menu stands on: the cell at the top and the end of the selection.
 * For a caret it is the cell that holds the caret.
 */
export function tableAnchor(state: EditorState): number | null {
  if (!isInTable(state)) return null;
  try {
    const rect = selectedRect(state);
    const relative = rect.map.map[rect.top * rect.map.width + rect.right - 1];
    return relative === undefined ? null : rect.tableStart + relative;
  } catch {
    return null;
  }
}

/** The number of rows at the top whose cells are all header cells. */
function headRows(table: ProseNode): number {
  let count = 0;
  for (let index = 0; index < table.childCount; index += 1) {
    const row = table.child(index);
    let header = row.childCount > 0;
    row.forEach((cell) => {
      if (cell.type.name !== "tableHeader") header = false;
    });
    if (!header) break;
    count += 1;
  }
  return count;
}

/** The innermost table that holds the selection. */
function editingTable(state: EditorState): number | null {
  const at = state.selection instanceof CellSelection ? state.selection.$anchorCell : state.selection.$from;
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.spec.tableRole === "table") return at.before(depth);
  }
  return null;
}

/**
 * The place of each cell in its grid, for the drawing.
 * A header in the head is a column header, and any other header is a row header.
 * The rule under the head is marked on the cells that end the head. A header above
 * another row of the head carries a rule of its own.
 */
function cellMarks(state: EditorState): DecorationSet {
  const decorations: Decoration[] = [];
  const editing = editingTable(state);
  state.doc.descendants((node, pos) => {
    if (node.type.spec.tableRole !== "table") return;
    if (pos === editing) decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-editing": "" }));
    const map = TableMap.get(node);
    const head = headRows(node);
    const seen = new Set<number>();
    for (const relative of map.map) {
      if (seen.has(relative)) continue;
      seen.add(relative);
      const cell = node.nodeAt(relative);
      if (!cell) continue;
      const rect = map.findCell(relative);
      const attrs: Record<string, string> = {};
      if (rect.left === 0) attrs["data-start"] = "";
      if (rect.right === map.width) attrs["data-end"] = "";
      if (rect.bottom === map.height) attrs["data-last"] = "";
      if (cell.type.name === "tableHeader") {
        const inHead = rect.bottom <= head;
        attrs.scope = inHead ? "col" : "row";
        if (inHead) attrs["data-rule"] = rect.bottom === head ? "head" : "group";
      }
      const at = pos + 1 + relative;
      decorations.push(Decoration.node(at, at + cell.nodeSize, attrs));
    }
  });
  return DecorationSet.create(state.doc, decorations);
}

const cellPlace: Plugin<DecorationSet> = new Plugin<DecorationSet>({
  state: {
    init: (_, state) => cellMarks(state),
    apply: (tr, previous, _, state) => (tr.docChanged || tr.selectionSet ? cellMarks(state) : previous),
  },
  props: {
    decorations(state): DecorationSet | undefined {
      return cellPlace.getState(state);
    },
  },
});

/** The table node, with the cell keys and the place of each cell. */
export const PageTable = Table.extend({
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Tab: () => tabInTable(this.editor.state, (tr) => this.editor.view.dispatch(tr)),
      "Shift-Tab": () => shiftTabInTable(this.editor.state, (tr) => this.editor.view.dispatch(tr)),
    };
  },
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), cellPlace];
  },
});
