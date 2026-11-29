/**
 * Where the selection stands, in words a test can compare.
 * A text selection names the block that holds its head, the blocks around
 * that block, and the offset in it. A node selection names the node.
 */

import { NodeSelection, TextSelection, type EditorState } from "@tiptap/pm/state";

export type CaretReport = {
  kind: "text" | "node" | "other";
  empty: boolean;
  /** The selected node, for a node selection. */
  node: string | null;
  /** The block that holds the head. */
  parent: string;
  /** The blocks that hold the parent, from the outermost, without the document. */
  within: string[];
  /** The index of the parent in the block that holds it. */
  index: number;
  offset: number;
  atEnd: boolean;
  text: string;
};

export function caretReport(state: EditorState): CaretReport {
  const selection = state.selection;
  const $head = selection.$head;
  const kind = selection instanceof TextSelection ? "text" : selection instanceof NodeSelection ? "node" : "other";
  const within: string[] = [];
  for (let depth = 1; depth < $head.depth; depth += 1) within.push($head.node(depth).type.name);
  return {
    kind,
    empty: selection.empty,
    node: selection instanceof NodeSelection ? selection.node.type.name : null,
    parent: $head.parent.type.name,
    within,
    index: $head.depth > 0 ? $head.index($head.depth - 1) : 0,
    offset: $head.parentOffset,
    atEnd: $head.parentOffset === $head.parent.content.size,
    text: $head.parent.textContent,
  };
}
