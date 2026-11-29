/**
 * The title stored as the text of a statement's name or an environment's head.
 * The menu writes it. A formula kept in an unedited title adds no letters, and
 * is left in place until the title changes.
 */

import type { Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/** The letters of the title. A formula inside it contributes none. */
export function titleText(node: ProseNode): string {
  return node.firstChild?.textContent ?? "";
}

/**
 * Replaces the title when it differs.
 * The container's position does not move. An equal title leaves `tr` as it is.
 */
export function replaceTitle(tr: Transaction, containerPos: number, title: string): Transaction {
  const node = tr.doc.nodeAt(containerPos);
  const head = node?.firstChild;
  if (!node || !head || head.textContent === title) return tr;
  const start = containerPos + 2;
  const end = containerPos + 1 + head.nodeSize - 1;
  let next = tr;
  if (start < end) next = next.delete(start, end);
  if (title !== "") next = next.insertText(title, start);
  return next;
}

/** Writes the title and returns whether the document changed. */
export function writeTitle(editor: Editor, containerPos: number, title: string): boolean {
  const node = editor.state.doc.nodeAt(containerPos);
  if (!node || titleText(node) === title) return false;
  editor.view.dispatch(replaceTitle(editor.state.tr, containerPos, title));
  return true;
}
