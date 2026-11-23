/**
 * A run of sibling blocks.
 * The selection, and the commands that move or delete that run, live here.
 * The box that chooses the run lives with the marquee.
 */

import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { previewAt } from "../math/preview.ts";
import { holds } from "../shared/transaction.ts";

export class BlockRangeSelection extends Selection {
  constructor($anchor: ReturnType<ProseNode["resolve"]>, $head: ReturnType<ProseNode["resolve"]>) {
    super($anchor, $head);
    this.visible = false;
  }

  map(doc: ProseNode, mapping: { map: (pos: number) => number }) {
    const ends = rangeEnds(this);
    return selectBlocks(doc, mapping.map(ends.anchor), mapping.map(ends.head)) ?? Selection.near(doc.resolve(mapping.map(this.head)));
  }

  content() {
    return this.$from.doc.slice(this.from, this.to);
  }

  eq(other: Selection) {
    return other instanceof BlockRangeSelection && other.anchor === this.anchor && other.head === this.head;
  }

  toJSON() {
    return { type: "blockRange", anchor: this.anchor, head: this.head };
  }

  getBookmark() {
    const ends = rangeEnds(this);
    return new BlockRangeBookmark(ends.anchor, ends.head);
  }

  static fromJSON(doc: ProseNode, json: { anchor: number; head: number }) {
    const selection = selectBlocks(doc, json.anchor, json.head);
    if (!selection) throw new RangeError("Invalid block range");
    return selection;
  }

  static create(doc: ProseNode, anchor: number, head: number) {
    return selectBlocks(doc, anchor, head);
  }
}

Selection.jsonID("blockRange", BlockRangeSelection);

class BlockRangeBookmark {
  constructor(
    private anchor: number,
    private head: number,
  ) {}

  map(mapping: { map: (pos: number) => number }) {
    return new BlockRangeBookmark(mapping.map(this.anchor), mapping.map(this.head));
  }

  resolve(doc: ProseNode) {
    return selectBlocks(doc, this.anchor, this.head) ?? Selection.near(doc.resolve(Math.min(this.head, doc.content.size)));
  }
}

export function selectableChild(parentName: string, node: ProseNode): boolean {
  if (!node.isBlock) return false;
  if (parentName === "statement" && node.type.name === "statementName") return false;
  if (parentName === "environment" && node.type.name === "environmentHead") return false;
  return true;
}

/** The block that begins at `pos`, or the block that ends there. */
export function endpointBlock(doc: ProseNode, pos: number): number | null {
  if (pos < 0 || pos > doc.content.size) return null;
  const at = doc.resolve(pos);
  if (at.nodeAfter?.isBlock && selectableChild(at.parent.type.name, at.nodeAfter)) return at.pos;
  if (at.nodeBefore?.isBlock && selectableChild(at.parent.type.name, at.nodeBefore)) {
    return at.pos - at.nodeBefore.nodeSize;
  }
  return null;
}

function blockContaining(doc: ProseNode, pos: number): number | null {
  const at = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));
  for (let depth = at.depth; depth > 0; depth -= 1) {
    const node = at.node(depth);
    const parent = at.node(depth - 1);
    if (node.isBlock && selectableChild(parent.type.name, node)) return at.before(depth);
  }
  return endpointBlock(doc, pos);
}

/**
 * The selection of the sibling blocks from `anchorPos` through `headPos`.
 * One block is a node selection, so the keys of a selected block still apply.
 */
export function selectBlocks(doc: ProseNode, anchorPos: number, headPos: number): Selection | null {
  const anchor = endpointBlock(doc, anchorPos) ?? blockContaining(doc, anchorPos);
  const head = endpointBlock(doc, headPos) ?? blockContaining(doc, headPos);
  if (anchor == null || head == null) return null;
  const $anchor = doc.resolve(anchor);
  const $head = doc.resolve(head);
  if ($anchor.parent !== $head.parent || !$anchor.nodeAfter?.isBlock || !$head.nodeAfter?.isBlock) return null;
  if (!selectableChild($anchor.parent.type.name, $anchor.nodeAfter)) return null;
  if (!selectableChild($head.parent.type.name, $head.nodeAfter)) return null;
  if (anchor === head) {
    if (!NodeSelection.isSelectable($anchor.nodeAfter)) return null;
    return NodeSelection.create(doc, anchor);
  }
  const anchorEnd = anchor + $anchor.nodeAfter.nodeSize;
  const headEnd = head + $head.nodeAfter.nodeSize;
  const $selectionAnchor = doc.resolve(head >= anchor ? anchor : anchorEnd);
  const $selectionHead = doc.resolve(head >= anchor ? headEnd : head);
  return new BlockRangeSelection($selectionAnchor, $selectionHead);
}

function parentStart(doc: ProseNode, blockPos: number): number {
  return doc.resolve(blockPos).start();
}

export function neighborBlock(doc: ProseNode, blockPos: number, direction: -1 | 1): number | null {
  const at = doc.resolve(blockPos);
  if (!at.nodeAfter?.isBlock) return null;
  const parent = at.parent;
  let index = at.index() + direction;
  while (index >= 0 && index < parent.childCount) {
    const child = parent.child(index);
    if (selectableChild(parent.type.name, child)) {
      let pos = parentStart(doc, blockPos);
      for (let cursor = 0; cursor < index; cursor += 1) pos += parent.child(cursor).nodeSize;
      return pos;
    }
    index += direction;
  }
  return null;
}

/** The anchor block and the head block of a range. A boundary between two blocks belongs to the block inside the range. */
export function rangeEnds(selection: BlockRangeSelection): { anchor: number; head: number } {
  const covered: number[] = [];
  let cursor = selection.$from.start();
  const parent = selection.$from.parent;
  for (let index = 0; index < parent.childCount; index += 1) {
    const child = parent.child(index);
    const end = cursor + child.nodeSize;
    if (cursor >= selection.from && end <= selection.to && child.isBlock) covered.push(cursor);
    cursor = end;
  }
  const first = covered[0] ?? selection.from;
  const last = covered[covered.length - 1] ?? selection.from;
  const headAtStart = selection.head === selection.from;
  return { anchor: headAtStart ? last : first, head: headAtStart ? first : last };
}

/** Moves a block range by one sibling. Shift keeps the anchor and moves the head. */
export function moveBlockRange(doc: ProseNode, selection: BlockRangeSelection, direction: -1 | 1, extend: boolean): Selection | null {
  const ends = rangeEnds(selection);
  const edge = extend ? ends.head : direction > 0 ? Math.max(ends.anchor, ends.head) : Math.min(ends.anchor, ends.head);
  const next = neighborBlock(doc, edge, direction);
  if (next == null) return extend ? selection : null;
  return selectBlocks(doc, extend ? ends.anchor : next, next);
}

function repairNode(state: EditorState, parentName: string): ProseNode | null {
  const paragraph = state.schema.nodes.paragraph?.create();
  if (!paragraph) return null;
  if (parentName === "bulletList" || parentName === "orderedList") {
    const item = state.schema.nodes.listItem?.create(null, paragraph);
    return item ?? null;
  }
  if (parentName === "taskList") {
    const item = state.schema.nodes.taskItem?.create(null, paragraph);
    return item ?? null;
  }
  return paragraph;
}

/** Deletes the blocks in a range. A parent that cannot be empty keeps one empty line. */
export function deleteBlockRange(state: EditorState): Transaction | null {
  const selection = state.selection;
  if (!(selection instanceof BlockRangeSelection)) return null;
  const from = selection.from;
  const to = selection.to;
  const parentName = selection.$from.parent.type.name;
  let tr = state.tr.delete(from, to);
  if (!holds(tr)) {
    const mapped = tr.mapping.map(from);
    const node = repairNode(state, parentName);
    if (!node) return null;
    tr = state.tr.delete(from, to).insert(mapped, node);
    if (!holds(tr)) return null;
  }
  const caretAt = Math.min(tr.mapping.map(from), tr.doc.content.size);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(caretAt), 1)).scrollIntoView();
}

/** Block positions covered by the selection, outermost blocks of the range only. */
export function selectedBlockPositions(state: EditorState): number[] {
  const selection = state.selection;
  const preview = previewAt(state);
  if (selection instanceof NodeSelection && selection.node.isBlock) {
    if (preview && preview.pos === selection.from) return [];
    return [selection.from];
  }
  if (!(selection instanceof BlockRangeSelection)) return [];
  const parent = selection.$from.parent;
  const positions: number[] = [];
  let cursor = selection.$from.start();
  for (let index = 0; index < parent.childCount; index += 1) {
    const child = parent.child(index);
    const end = cursor + child.nodeSize;
    if (cursor >= selection.from && end <= selection.to && child.isBlock) positions.push(cursor);
    cursor = end;
  }
  return positions;
}
