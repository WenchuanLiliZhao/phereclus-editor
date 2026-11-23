/**
 * Two checks an insertion makes before it dispatches.
 * `holds` asks whether the document still satisfies the schema.
 * `selectedNode` selects the node that was just placed.
 */

import type { Transaction } from "@tiptap/pm/state";
import { NodeSelection } from "@tiptap/pm/state";

export function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
}

export function selectedNode(tr: Transaction, pos: number): Transaction | null {
  if (!tr.doc.nodeAt(pos)) return null;
  return tr.setSelection(NodeSelection.create(tr.doc, pos));
}
