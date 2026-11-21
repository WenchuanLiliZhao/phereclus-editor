/**
 * Insertion of a figure.
 * A circle is the drawing this insertion makes. The block is placed as a block
 * formula is placed, and then selected.
 */

import type { Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { NodeSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { CIRCLE_KIND, DEFAULT_TURNS } from "../../blocks/figure/index.ts";

export type { FigureSources } from "../../blocks/figure/index.ts";

function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
}

function selectedNode(tr: Transaction, pos: number): Transaction | null {
  if (!tr.doc.nodeAt(pos)) return null;
  return tr.setSelection(NodeSelection.create(tr.doc, pos));
}

function openParagraphAfter(tr: Transaction, figurePos: number): Transaction {
  const figure = tr.doc.nodeAt(figurePos);
  if (!figure) return tr;
  const nextPos = figurePos + figure.nodeSize;
  const next = tr.doc.nodeAt(nextPos);
  if (next?.type.name !== "paragraph") return tr;
  return tr.setNodeMarkup(nextPos, undefined, { ...next.attrs, opens: true });
}

function place(state: EditorState, node: ProseNode, range?: { from: number; to: number }): Transaction | null {
  const selection = state.selection;
  if (!range && selection instanceof NodeSelection) {
    const pos = selection.to;
    const tr = selectedNode(openParagraphAfter(state.tr.insert(pos, node), pos), pos);
    return tr && holds(tr) ? tr : null;
  }

  let tr = state.tr;
  if (range) tr = tr.delete(range.from, range.to);
  else if (!selection.empty) {
    if (!selection.$from.sameParent(selection.$to)) return null;
    tr = tr.delete(selection.from, selection.to);
  }

  const at = tr.selection.$from;
  const parent = at.parent;
  if (!parent.isTextblock) return null;
  const start = at.before();
  const end = at.after();
  const left = parent.cut(0, at.parentOffset);
  const right = parent.cut(at.parentOffset);
  const parts: ProseNode[] = [];
  if (left.content.size > 0) parts.push(parent.type.create(parent.attrs, left.content));
  parts.push(node);
  if (right.content.size > 0) {
    const attrs =
      left.content.size > 0 && parent.type.name === "paragraph"
        ? { ...parent.attrs, opens: false }
        : parent.attrs;
    parts.push(parent.type.create(attrs, right.content));
  }

  let pos = start;
  if (left.content.size > 0) pos += parent.type.create(parent.attrs, left.content).nodeSize;
  try {
    tr.doc.replace(start, end, new Slice(Fragment.from(parts), 0, 0)).check();
  } catch {
    const fallback = selectedNode(tr.insert(end, node), end);
    return fallback && holds(fallback) ? fallback : null;
  }
  const replacedHost = left.content.size === 0 && right.content.size === 0;
  let next = tr.replaceWith(start, end, Fragment.from(parts));
  if (replacedHost) next = openParagraphAfter(next, pos);
  const replaced = selectedNode(next, pos);
  return replaced && holds(replaced) ? replaced : null;
}

function circleNode(type: NodeType): ProseNode {
  return type.create({
    form: "builtin",
    kind: CIRCLE_KIND,
    src: "",
    caption: "",
    params: { version: 1, turns: DEFAULT_TURNS },
  });
}

/** Inserts a circle and selects it. Returns its position, or null when the schema refuses. */
export function insertFigure(editor: Editor, range?: { from: number; to: number }): number | null {
  const type = editor.state.schema.nodes.figure;
  if (!type) return null;
  const tr = place(editor.state, circleNode(type), range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && selection.node.type.name === "figure") return selection.from;
  return null;
}
