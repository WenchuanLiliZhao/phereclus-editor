/**
 * Inserts an environment or a qed mark.
 * A slash range is deleted. An empty paragraph is replaced by the environment.
 * The caret is placed in the body, so the head keeps its word until it is edited.
 */

import type { Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

export type QedKind = "step" | "end";

function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
}

function environmentNode(type: NodeType, head: NodeType, paragraph: NodeType, kind: string): ProseNode {
  return type.create({ kind }, [head.create(), paragraph.create()]);
}

/** Places the caret at the start of the first body block of the environment at `pos`. */
function caretInBody(tr: Transaction, pos: number): Transaction | null {
  const node = tr.doc.nodeAt(pos);
  const head = node?.firstChild;
  const body = node && node.childCount > 1 ? node.child(1) : null;
  if (!node || node.type.name !== "environment" || head?.type.name !== "environmentHead" || !body?.isTextblock) {
    return null;
  }
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1 + head.nodeSize + 1));
}

function environmentTransaction(
  state: EditorState,
  type: NodeType,
  head: NodeType,
  paragraph: NodeType,
  kind: string,
  range?: { from: number; to: number },
): Transaction | null {
  const selection = state.selection;
  if (!range && !(selection instanceof TextSelection)) {
    const pos = selection.to;
    const tr = caretInBody(state.tr.insert(pos, environmentNode(type, head, paragraph, kind)), pos);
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
  const node = environmentNode(type, head, paragraph, kind);
  const start = at.before();
  const end = at.after();
  const left = parent.cut(0, at.parentOffset);
  const right = parent.cut(at.parentOffset);
  const parts: ProseNode[] = [];
  if (left.content.size > 0) parts.push(parent.type.create(parent.attrs, left.content));
  parts.push(node);
  if (right.content.size > 0) parts.push(parent.type.create(parent.attrs, right.content));

  let pos = start;
  if (left.content.size > 0) pos += parent.type.create(parent.attrs, left.content).nodeSize;
  try {
    tr.doc.replace(start, end, new Slice(Fragment.from(parts), 0, 0)).check();
  } catch {
    const fallback = caretInBody(tr.insert(end, node), end);
    return fallback && holds(fallback) ? fallback : null;
  }
  const replaced = caretInBody(tr.replaceWith(start, end, Fragment.from(parts)), pos);
  return replaced && holds(replaced) ? replaced : null;
}

/**
 * Inserts an environment and returns its position.
 * The result is null when the kind is not allowed, or the schema refuses the node.
 */
export function insertEnvironment(
  editor: Editor,
  kind: string,
  range?: { from: number; to: number },
  allowed?: ReadonlySet<string>,
): number | null {
  const type = editor.state.schema.nodes.environment;
  const head = editor.state.schema.nodes.environmentHead;
  const paragraph = editor.state.schema.nodes.paragraph;
  if (!type || !head || !paragraph) return null;
  if (allowed ? !allowed.has(kind) : kind !== "proof") return null;
  const tr = environmentTransaction(editor.state, type, head, paragraph, kind, range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const at = editor.state.selection.$from;
  if (at.depth < 2 || at.node(-1).type.name !== "environment") return null;
  return at.before(-1);
}

/**
 * Inserts a qed mark in place of `range`.
 * The result is false when the parent cannot hold an inline atom.
 */
export function insertQed(editor: Editor, kind: QedKind, range: { from: number; to: number }): boolean {
  const type = editor.schema.nodes.qed;
  if (!type) return false;
  let tr = editor.state.tr.delete(range.from, range.to);
  const at = tr.selection.$from;
  if (!at.parent.isTextblock || !at.parent.canReplaceWith(at.index(), at.index(), type)) return false;
  const node = type.create({ kind });
  const pos = at.pos;
  tr = tr.insert(pos, node);
  const after = Math.min(pos + node.nodeSize, tr.doc.content.size);
  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(after), 1));
  if (!holds(tr)) return false;
  editor.view.dispatch(tr);
  return true;
}
