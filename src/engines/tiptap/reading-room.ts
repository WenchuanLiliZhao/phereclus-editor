/**
 * Room under the line being written.
 * The reading keeps the same room in its padding, so the page can scroll
 * until that room stands under the last line. The scroll runs only when
 * the caret is near the end of the writing.
 */

import { NodeSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** The room under the line, in pixels. The reading's padding uses the same number. */
export const WRITING_ROOM = 370;

/** How near the end of the writing the caret still counts as the foot of the page. */
export const WRITING_FOOT = 80;

export function writingScrollDelta(room: number, contentBelow: number): number {
  if (room >= WRITING_ROOM) return 0;
  if (contentBelow > WRITING_FOOT) return 0;
  const delta = WRITING_ROOM - room;
  return delta >= 1 ? delta : 0;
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

function anchorBottom(view: EditorView): number | null {
  const active = document.activeElement;
  if (active instanceof HTMLElement && view.dom.contains(active)) {
    const source = active.closest("[data-testid='math-source']");
    if (source instanceof HTMLElement) return source.getBoundingClientRect().bottom;
  }
  try {
    const selection = view.state.selection;
    if (selection instanceof NodeSelection) {
      const dom = view.nodeDOM(selection.from);
      if (dom instanceof HTMLElement) return dom.getBoundingClientRect().bottom;
    }
    return view.coordsAtPos(selection.head).bottom;
  } catch {
    return null;
  }
}

export function keepWritingRoom(view: EditorView) {
  if (view.isDestroyed) return;
  const bottom = anchorBottom(view);
  if (bottom == null) return;
  const scroller = scrollParent(view.dom) ?? document.scrollingElement;
  if (!(scroller instanceof HTMLElement) || scroller.clientHeight === 0) return;
  const rect = scroller.getBoundingClientRect();
  const portBottom = Math.min(rect.bottom, window.innerHeight);
  const room = portBottom - bottom;
  const contentBelow = view.dom.getBoundingClientRect().bottom - bottom;
  const delta = writingScrollDelta(room, contentBelow);
  if (delta === 0) return;
  scroller.scrollTop += delta;
}
