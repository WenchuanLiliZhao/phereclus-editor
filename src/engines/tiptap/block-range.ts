/**
 * A run of sibling blocks chosen with a box.
 * A drag that starts anywhere in the page outside the text draws a box, in the
 * sheet or in the room beside it, and the blocks the box covers are selected.
 * A drag that starts in the text is left to the text selection. The bar beside
 * a block still moves that block.
 */

import { Extension } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, Selection, TextSelection } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { EditorView } from "@tiptap/pm/view";
import { previewAt } from "./math.ts";

const MARK = "block-selected";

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

function selectableChild(parentName: string, node: ProseNode): boolean {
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
function rangeEnds(selection: BlockRangeSelection): { anchor: number; head: number } {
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

function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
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

type Child = { pos: number; node: ProseNode };

function childrenOf(doc: ProseNode, parentPos: number | null): Child[] {
  const parent = parentPos == null ? doc : doc.nodeAt(parentPos);
  if (!parent) return [];
  const list: Child[] = [];
  let pos = parentPos == null ? 0 : parentPos + 1;
  for (let index = 0; index < parent.childCount; index += 1) {
    const node = parent.child(index);
    if (selectableChild(parent.type.name, node)) list.push({ pos, node });
    pos += node.nodeSize;
  }
  return list;
}

function blockBox(view: EditorView, pos: number): DOMRect | null {
  const dom = view.nodeDOM(pos);
  if (!(dom instanceof HTMLElement)) return null;
  const box = dom.getBoundingClientRect();
  if (box.height === 0 && box.width === 0) return null;
  return box;
}

function childAtY(view: EditorView, parentPos: number | null, y: number): Child | null {
  const children = childrenOf(view.state.doc, parentPos);
  let containing: Child | null = null;
  let nearest: Child | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const child of children) {
    const box = blockBox(view, child.pos);
    if (!box) continue;
    const gap = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
    if (gap === 0) containing = child;
    if (gap < distance) {
      distance = gap;
      nearest = child;
    }
  }
  return containing ?? nearest;
}

/** The block child of the parent whose box holds `y`, heads included. Null as the parent is the document. */
function blockHolding(view: EditorView, parentPos: number | null, y: number): Child | null {
  const parent = parentPos == null ? view.state.doc : view.state.doc.nodeAt(parentPos);
  if (!parent) return null;
  let pos = parentPos == null ? 0 : parentPos + 1;
  for (let index = 0; index < parent.childCount; index += 1) {
    const node = parent.child(index);
    if (node.isBlock) {
      const box = blockBox(view, pos);
      if (box && y >= box.top && y <= box.bottom) return { pos, node };
    }
    pos += node.nodeSize;
  }
  return null;
}

/**
 * Whether the point falls in the text of a block.
 * A point beside a block, in the indent of a list, between two blocks, or
 * outside the writing is not text, and a press there starts the box.
 */
export function inText(view: EditorView, x: number, y: number): boolean {
  // Null is the document. A block position cannot name it: the first block also starts at 0.
  let parentPos: number | null = null;
  for (let depth = 0; depth < 32; depth += 1) {
    const child = blockHolding(view, parentPos, y);
    if (!child || (parentPos != null && child.pos <= parentPos)) return false;
    const box = blockBox(view, child.pos);
    if (!box || x < box.left || x > box.right) return false;
    if (!child.node.content.firstChild?.isBlock) return true;
    parentPos = child.pos;
  }
  return true;
}

const LIST_NAMES = new Set(["bulletList", "orderedList", "taskList"]);
const ITEM_NAMES = new Set(["listItem", "taskItem"]);

function overlapping(view: EditorView, parentPos: number | null, top: number, bottom: number): Child[] {
  return childrenOf(view.state.doc, parentPos).filter((child) => {
    const box = blockBox(view, child.pos);
    return box !== null && box.bottom > top && box.top < bottom;
  });
}

/**
 * The sibling blocks a box covers, from `top` to `bottom`.
 * The box takes the children of the document it overlaps. When it overlaps one
 * block only, it goes into that block if it reaches the block's children and
 * misses the block's own line: the item line of a list item, or the head of a
 * statement. A list has no line of its own, so the box always goes into it.
 */
export function bandBlocks(view: EditorView, top: number, bottom: number): Child[] {
  let hits = overlapping(view, null, top, bottom);
  for (let depth = 0; depth < 32 && hits.length === 1; depth += 1) {
    const only = hits[0]!;
    const inner = overlapping(view, only.pos, top, bottom);
    if (inner.length === 0) break;
    const first = only.node.firstChild;
    const ownLine = ITEM_NAMES.has(only.node.type.name) || (first !== null && !selectableChild(only.node.type.name, first));
    if (ownLine && !LIST_NAMES.has(only.node.type.name)) {
      const line = blockBox(view, only.pos + 1);
      if (!line || (line.bottom > top && line.top < bottom)) break;
    }
    hits = inner;
  }
  return hits;
}

/** The anchor block of a block selection, or null when the selection holds no block. */
function blockAnchor(state: EditorState): number | null {
  const selection = state.selection;
  if (selection instanceof BlockRangeSelection) return rangeEnds(selection).anchor;
  if (selection instanceof NodeSelection && selection.node.isBlock) return selection.from;
  return null;
}

function parentOf(doc: ProseNode, blockPos: number): number | null {
  const at = doc.resolve(blockPos);
  return at.depth === 0 ? null : at.before();
}

function scrollParent(node: HTMLElement): HTMLElement | null {
  let current = node.parentElement;
  while (current) {
    const overflow = getComputedStyle(current).overflowY;
    if (overflow === "auto" || overflow === "scroll") return current;
    current = current.parentElement;
  }
  return null;
}

type Port = { top: number; bottom: number; left: number; right: number };

/** The part of the window the scroller shows. */
function portOf(scroller: HTMLElement): Port {
  const screen = { top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth };
  if (scroller === document.scrollingElement) return screen;
  const rect = scroller.getBoundingClientRect();
  return {
    top: Math.max(rect.top, screen.top),
    bottom: Math.min(rect.bottom, screen.bottom),
    left: Math.max(rect.left, screen.left),
    right: Math.min(rect.right, screen.right),
  };
}

/** The pixels to scroll in one frame while the pointer stands near the top or the foot of the port. */
function edgeSpeed(port: Port, y: number): number {
  const edge = 32;
  const most = 24;
  if (y < port.top + edge) return -Math.ceil(most * Math.min(1, (port.top + edge - y) / edge));
  if (y > port.bottom - edge) return Math.ceil(most * Math.min(1, (y - (port.bottom - edge)) / edge));
  return 0;
}

const MARQUEE = "block-marquee";
const BOX = "block-marquee-box";

type Drag = {
  /** Where the pointer went down, and the scroll at that moment, so the box keeps its corner when the page scrolls. */
  x: number;
  y: number;
  scrollTop: number;
  scrollLeft: number;
  pointerX: number;
  pointerY: number;
  /** The anchor block when Shift extends a block selection. */
  extend: number | null;
  /** The selection the box returns to when it covers no block. */
  before: Selection;
  active: boolean;
};

class Marquee {
  private root: HTMLElement;
  private drag: Drag | null = null;
  private box: HTMLDivElement | null = null;
  private frame = 0;

  constructor(private view: EditorView) {
    // The whole page the reading scrolls in, so the room beside the sheet draws the box too.
    this.root = this.scroller();
    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.onScroll = this.onScroll.bind(this);
    this.tick = this.tick.bind(this);
    this.root.addEventListener("pointerdown", this.onDown, true);
  }

  update(view: EditorView) {
    this.view = view;
  }

  destroy() {
    this.root.removeEventListener("pointerdown", this.onDown, true);
    this.clearDrag();
  }

  private scroller(): HTMLElement {
    const found = scrollParent(this.view.dom) ?? document.scrollingElement;
    return found instanceof HTMLElement ? found : document.documentElement;
  }

  private ignored(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return true;
    if (
      target.closest(
        "input, textarea, select, button, a, label, [role='button'], [role='menu'], [role='dialog'], [data-testid='block-bar'], [data-testid='comment-note'], [data-testid='comment-source'], [data-testid='comment-window'], [data-testid='math-source']",
      ) !== null
    ) {
      return true;
    }
    const editable = target.closest("[contenteditable='true']");
    return editable !== null && editable !== this.view.dom;
  }

  private onDown(event: PointerEvent) {
    if (event.button !== 0 || event.pointerType === "touch" || this.view.isDestroyed) return;
    if (this.ignored(event.target) || inText(this.view, event.clientX, event.clientY)) return;
    event.preventDefault();
    event.stopPropagation();
    const state = this.view.state;
    const scroller = this.scroller();
    const anchor = event.shiftKey ? blockAnchor(state) : null;
    const held = blockAnchor(state) !== null;
    this.drag = {
      x: event.clientX,
      y: event.clientY,
      scrollTop: scroller.scrollTop,
      scrollLeft: scroller.scrollLeft,
      pointerX: event.clientX,
      pointerY: event.clientY,
      extend: anchor,
      before: held ? TextSelection.near(state.doc.resolve(Math.min(state.selection.from + 1, state.doc.content.size)), 1) : state.selection,
      active: false,
    };
    document.documentElement.classList.add(MARQUEE);
    document.addEventListener("pointermove", this.onMove);
    document.addEventListener("pointerup", this.onUp);
    document.addEventListener("pointercancel", this.onUp);
    document.addEventListener("scroll", this.onScroll, true);
  }

  private onMove(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || this.view.isDestroyed) return;
    if (event.buttons === 0) {
      this.onUp(event);
      return;
    }
    drag.pointerX = event.clientX;
    drag.pointerY = event.clientY;
    if (!drag.active && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    event.preventDefault();
    if (!drag.active) {
      drag.active = true;
      if (drag.extend === null) {
        this.box = document.createElement("div");
        this.box.className = BOX;
        this.box.setAttribute("data-testid", BOX);
        document.body.append(this.box);
      }
      this.frame = requestAnimationFrame(this.tick);
    }
    this.paint();
  }

  private onScroll() {
    if (this.drag?.active) this.paint();
  }

  /** The page scrolls while the pointer stands near the top or the foot of the port, as long as the button is held. */
  private tick() {
    const drag = this.drag;
    if (!drag?.active || this.view.isDestroyed) return;
    const scroller = this.scroller();
    const speed = edgeSpeed(portOf(scroller), drag.pointerY);
    if (speed !== 0) scroller.scrollTop += speed;
    this.frame = requestAnimationFrame(this.tick);
  }

  private paint() {
    const drag = this.drag;
    if (!drag || this.view.isDestroyed) return;
    const scroller = this.scroller();
    const startX = drag.x - (scroller.scrollLeft - drag.scrollLeft);
    const startY = drag.y - (scroller.scrollTop - drag.scrollTop);
    const top = Math.min(startY, drag.pointerY);
    const bottom = Math.max(startY, drag.pointerY);
    if (this.box) {
      const port = portOf(scroller);
      const left = Math.max(Math.min(startX, drag.pointerX), port.left);
      const right = Math.min(Math.max(startX, drag.pointerX), port.right);
      const shownTop = Math.max(top, port.top);
      const shownBottom = Math.min(bottom, port.bottom);
      this.box.style.left = `${left}px`;
      this.box.style.top = `${shownTop}px`;
      this.box.style.width = `${Math.max(0, right - left)}px`;
      this.box.style.height = `${Math.max(0, shownBottom - shownTop)}px`;
    }
    const doc = this.view.state.doc;
    let selection: Selection | null;
    if (drag.extend !== null) {
      const head = childAtY(this.view, parentOf(doc, drag.extend), drag.pointerY);
      selection = head ? selectBlocks(doc, drag.extend, head.pos) : null;
    } else {
      const hits = bandBlocks(this.view, top, bottom);
      const first = hits[0];
      const last = hits[hits.length - 1];
      if (!first || !last) selection = drag.before;
      else if (drag.pointerY < startY) selection = selectBlocks(doc, last.pos, first.pos);
      else selection = selectBlocks(doc, first.pos, last.pos);
    }
    if (!selection || selection.eq(this.view.state.selection)) return;
    this.view.dispatch(this.view.state.tr.setSelection(selection));
  }

  private onUp(event: PointerEvent) {
    const drag = this.drag;
    this.clearDrag();
    if (!drag || this.view.isDestroyed || event.type !== "pointerup") return;
    if (drag.active) {
      if (blockAnchor(this.view.state) !== null) this.view.focus();
      return;
    }
    this.click(drag);
  }

  /** A press that does not move. Shift extends a block selection; otherwise the caret goes to the nearest place in the writing. */
  private click(drag: Drag) {
    const view = this.view;
    const doc = view.state.doc;
    let selection: Selection | null = null;
    if (drag.extend !== null) {
      const head = childAtY(view, parentOf(doc, drag.extend), drag.y);
      selection = head ? selectBlocks(doc, drag.extend, head.pos) : null;
    } else {
      const prose = view.dom.getBoundingClientRect();
      if (drag.y < prose.top) return;
      const left = Math.min(Math.max(drag.x, prose.left + 1), prose.right - 1);
      const top = Math.min(Math.max(drag.y, prose.top + 1), prose.bottom - 1);
      const found = view.posAtCoords({ left, top });
      if (found) selection = TextSelection.near(doc.resolve(found.pos));
    }
    if (selection && !selection.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(selection));
    view.focus();
  }

  private clearDrag() {
    document.removeEventListener("pointermove", this.onMove);
    document.removeEventListener("pointerup", this.onUp);
    document.removeEventListener("pointercancel", this.onUp);
    document.removeEventListener("scroll", this.onScroll, true);
    cancelAnimationFrame(this.frame);
    this.box?.remove();
    this.box = null;
    document.documentElement.classList.remove(MARQUEE);
    this.drag = null;
  }
}

export const BlockMarquee = Extension.create({
  name: "blockMarquee",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        view(editorView) {
          return new Marquee(editorView);
        },
        props: {
          decorations(state) {
            const positions = selectedBlockPositions(state);
            if (positions.length === 0) return null;
            return DecorationSet.create(
              state.doc,
              positions.flatMap((pos) => {
                const node = state.doc.nodeAt(pos);
                if (!node) return [];
                return [Decoration.node(pos, pos + node.nodeSize, { class: MARK }, { blockSelected: true })];
              }),
            );
          },
        },
      }),
    ];
  },
});
