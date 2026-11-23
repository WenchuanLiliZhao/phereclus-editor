/**
 * Inserts a formula and writes its source back.
 * A block formula splits the paragraph it replaces. Clearing the source keeps the formula.
 */

import type { Editor } from "@tiptap/core";
import type { Node as ProseNode, NodeType } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { placeBlock } from "../shared/place.ts";
import { holds, selectedNode } from "../shared/transaction.ts";
import { isMath } from "./index.ts";
import { previewKey } from "./preview.ts";

function inlineTransaction(state: EditorState, type: NodeType, range?: { from: number; to: number }): Transaction | null {
  const selection = state.selection;
  if (!range && selection instanceof NodeSelection) {
    const pos = selection.to;
    const tr = selectedNode(state.tr.insert(pos, type.create({ latex: "" })), pos);
    return tr && holds(tr) ? tr : null;
  }
  const from = range?.from ?? selection.from;
  const to = range?.to ?? selection.to;
  const same = range != null || selection.$from.sameParent(selection.$to);
  if (!same) return null;
  const latex = range != null || from === to ? "" : state.doc.textBetween(from, to, "\n");
  const tr = selectedNode(state.tr.replaceWith(from, to, type.create({ latex })), from);
  return tr && holds(tr) ? tr : null;
}

function blockTransaction(state: EditorState, type: NodeType, range?: { from: number; to: number }): Transaction | null {
  const selection = state.selection;
  const after = !range && selection instanceof NodeSelection;
  let latex = "";
  if (!after && !range && !selection.empty && selection.$from.sameParent(selection.$to)) {
    latex = state.doc.textBetween(selection.from, selection.to, "\n");
  }
  return placeBlock(state, type.create({ latex }), {
    range,
    insertAfter: (current) => current instanceof NodeSelection,
    opens: true,
    land: selectedNode,
  });
}

export type MathKind = "inlineMath" | "blockMath";

/** Inserts a formula and selects it. Returns its position, or null when the schema refuses. */
export function insertMath(editor: Editor, kind: MathKind, range?: { from: number; to: number }): number | null {
  const type = editor.state.schema.nodes[kind];
  if (!type) return null;
  const tr = kind === "inlineMath" ? inlineTransaction(editor.state, type, range) : blockTransaction(editor.state, type, range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && selection.node.type.name === kind) return selection.from;
  return null;
}

export type MathLeave = "stay" | "after" | "select" | "sentence";

/**
 * Writes the source into the formula. Space at either end is dropped.
 * What remains is stored, and an empty source is stored as an empty formula.
 * The formula is the region or the block that was created, so clearing it
 * does not remove it. The selection is a separate choice. `stay` leaves it.
 * `after` puts the caret after the formula. `select` selects the formula.
 * `sentence` puts the caret in the continuation after a block formula, the
 * sentence that follows it, and not in a paragraph that opens.
 */
export function commitMath(editor: Editor, source: string, place: MathLeave) {
  const preview = previewKey.getState(editor.state);
  if (!preview) return;
  const node = editor.state.doc.nodeAt(preview.pos);
  if (!isMath(node)) return;
  const pos = preview.pos;
  let tr = closeHistory(editor.state.tr).setMeta(previewKey, { clear: true });
  tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, latex: source.trim() });
  if (place === "after") tr = placeCaret(tr, pos, node);
  if (place === "sentence") tr = sentenceAfter(tr, pos, node);
  if (place === "select") tr = tr.setSelection(NodeSelection.create(tr.doc, pos));
  editor.view.dispatch(tr);
  if (place !== "stay") editor.view.focus();
}

function placeCaret(tr: Transaction, pos: number, node: ProseNode): Transaction {
  const end = pos + node.nodeSize;
  if (node.type.name === "inlineMath") {
    return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(end, tr.doc.content.size)), 1));
  }
  const $end = tr.doc.resolve(end);
  if ($end.nodeAfter?.isTextblock) return tr.setSelection(TextSelection.create(tr.doc, end + 1));
  const paragraph = tr.doc.type.schema.nodes.paragraph;
  if (!paragraph) return tr.setSelection(TextSelection.near($end, 1));
  tr = tr.insert(end, paragraph.create());
  return tr.setSelection(TextSelection.create(tr.doc, end + 1));
}

/* The line after a block formula is the sentence that continues its paragraph.
   A continuation that is already there is used. An empty paragraph that opens
   becomes that continuation. A paragraph that opens and has text stays, and an
   empty continuation is placed before it. Where nothing follows, the continuation
   is added. */
function sentenceAfter(tr: Transaction, pos: number, node: ProseNode): Transaction {
  if (node.type.name !== "blockMath") return placeCaret(tr, pos, node);
  const end = pos + node.nodeSize;
  const $end = tr.doc.resolve(end);
  const next = $end.nodeAfter;
  const paragraph = tr.doc.type.schema.nodes.paragraph;
  let nextTr = tr;
  if (!paragraph) {
    nextTr = tr.setSelection(TextSelection.near($end, 1));
  } else if (next?.type.name === "paragraph" && next.attrs.opens !== true) {
    nextTr = tr.setSelection(TextSelection.create(tr.doc, end + 1));
  } else if (next?.type.name === "paragraph" && next.content.size === 0) {
    nextTr = tr.setNodeMarkup(end, undefined, { ...next.attrs, opens: false });
    nextTr = nextTr.setSelection(TextSelection.create(nextTr.doc, end + 1));
  } else if ($end.parent.canReplaceWith($end.index(), $end.index(), paragraph)) {
    nextTr = tr.insert(end, paragraph.create({ opens: false }));
    nextTr = nextTr.setSelection(TextSelection.create(nextTr.doc, end + 1));
  } else if (next?.isTextblock) {
    nextTr = tr.setSelection(TextSelection.create(tr.doc, end + 1));
  } else {
    nextTr = tr.setSelection(TextSelection.near($end, 1));
  }
  return nextTr.scrollIntoView();
}
