/**
 * Inserts an environment or a qed mark.
 * A slash range is deleted. An empty paragraph is replaced by the environment.
 * The caret is placed in the body, so the head keeps its word until it is edited.
 */

import type { Editor } from "@tiptap/core";
import { type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { formKindSet } from "../../../notation/notation.ts";
import { placeBlock } from "../shared/place.ts";
import { holds } from "../shared/transaction.ts";

export type QedKind = "step" | "end";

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
  return placeBlock(state, environmentNode(type, head, paragraph, kind), {
    range,
    insertAfter: (selection) => !(selection instanceof TextSelection),
    opens: false,
    continues: true,
    land: caretInBody,
  });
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
  if (allowed ? !allowed.has(kind) : !formKindSet([]).has(kind)) return null;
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
