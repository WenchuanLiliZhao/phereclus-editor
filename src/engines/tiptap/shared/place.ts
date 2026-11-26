/**
 * Puts one block where the caret is.
 * A slash range is deleted first. Text before the caret stays in front of the
 * block, and text after it stays behind. When the schema refuses the split,
 * the block is inserted after the paragraph instead.
 */

import { Fragment, Slice, type Node as ProseNode } from "@tiptap/pm/model";
import type { EditorState, Selection, Transaction } from "@tiptap/pm/state";
import { holds } from "./transaction.ts";

export function placeBlock(
  state: EditorState,
  node: ProseNode,
  options: {
    range?: { from: number; to: number };
    insertAfter: (selection: Selection) => boolean;
    opens: boolean;
    continues?: boolean;
    land: (tr: Transaction, pos: number) => Transaction | null;
  },
): Transaction | null {
  const selection = state.selection;
  if (!options.range && options.insertAfter(selection)) {
    const pos = selection.to;
    const inserted = state.tr.insert(pos, node);
    const tr = options.land(options.opens ? openParagraphAfter(inserted, pos) : inserted, pos);
    return tr && holds(tr) ? tr : null;
  }

  let tr = state.tr;
  if (options.range) tr = tr.delete(options.range.from, options.range.to);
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
    /* Text on both sides: the part after the block is a continuation, even when the split paragraph was a new one. */
    const opened =
      options.opens && left.content.size > 0 && parent.type.name === "paragraph"
        ? { ...parent.attrs, opens: false }
        : parent.attrs;
    const attrs =
      options.continues && left.content.size > 0 && parent.type.name === "paragraph"
        ? { ...opened, continues: true }
        : opened;
    parts.push(parent.type.create(attrs, right.content));
  }

  let pos = start;
  if (left.content.size > 0) pos += parent.type.create(parent.attrs, left.content).nodeSize;
  try {
    tr.doc.replace(start, end, new Slice(Fragment.from(parts), 0, 0)).check();
  } catch {
    const fallback = options.land(tr.insert(end, node), end);
    return fallback && holds(fallback) ? fallback : null;
  }
  const replacedHost = left.content.size === 0 && right.content.size === 0;
  let next = tr.replaceWith(start, end, Fragment.from(parts));
  if (options.opens && replacedHost) next = openParagraphAfter(next, pos);
  const replaced = options.land(next, pos);
  return replaced && holds(replaced) ? replaced : null;
}

/* A paragraph that already followed the block was its own paragraph, so it opens. */
function openParagraphAfter(tr: Transaction, blockPos: number): Transaction {
  const block = tr.doc.nodeAt(blockPos);
  if (!block) return tr;
  const nextPos = blockPos + block.nodeSize;
  const next = tr.doc.nodeAt(nextPos);
  if (next?.type.name !== "paragraph") return tr;
  return tr.setNodeMarkup(nextPos, undefined, { ...next.attrs, opens: true });
}
