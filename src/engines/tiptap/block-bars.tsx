/**
 * The layer of bars beside the blocks that can be dragged.
 * It is drawn outside the editor element, in the same way as the formula source.
 */

import { useEffect, useRef, useState, type DragEvent, type ReactNode, type RefObject } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { blockBarChain, blockDom, focusBarChain, type BarTarget } from "./block-bars.ts";
import { CommentChrome } from "./comment-panel.tsx";
import styles from "./block-bars.module.scss";

type Placed = BarTarget & { top: number; left: number; width: number; height: number; tone: "quiet" | "strong" | "selected" };

function lengthOf(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const value = Number.parseFloat(raw);
  if (name === "--sp-2") return Number.isFinite(value) ? value : 8;
  return Number.isFinite(value) ? value : 4;
}

function readingFocused(editor: Editor): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  if (editor.view.dom.contains(active) || active === editor.view.dom) return true;
  return active.closest("[data-testid='math-source']") !== null;
}

function union(hover: readonly BarTarget[], focus: readonly BarTarget[], showFocus: boolean): BarTarget[] {
  const byPos = new Map<number, BarTarget>();
  if (showFocus) {
    for (const target of focus) byPos.set(target.pos, target);
  }
  for (const target of hover) byPos.set(target.pos, target);
  return [...byPos.values()];
}

function placeBars(
  editor: Editor,
  frame: HTMLElement,
  hover: readonly BarTarget[],
  focus: readonly BarTarget[],
  showFocus: boolean,
  pointer: number | null,
  selectedPos: number | null,
  editingPos: number | null,
): Placed[] {
  const frameBox = frame.getBoundingClientRect();
  const step = lengthOf("--sp-1");
  const gap = lengthOf("--sp-2");
  const placed: Placed[] = [];
  for (const target of union(hover, focus, showFocus)) {
    const dom = blockDom(editor.view, target.pos);
    if (!dom) continue;
    const box = dom.getBoundingClientRect();
    const edge = blockDom(editor.view, target.edgePos) ?? dom;
    const textLeft = edge.getBoundingClientRect().left - frameBox.left;
    const depth1Left = textLeft - gap - step;
    const left = target.depth === 1 ? depth1Left : depth1Left - (target.depth - 1) * (step + step);
    const width = target.depth === 1 ? step + gap : step + step;
    const pointed = pointer === target.pos;
    const focused = showFocus && focus.some((item) => item.pos === target.pos);
    const selected = showFocus && selectedPos === target.pos && selectedPos !== editingPos;
    placed.push({
      ...target,
      top: box.top - frameBox.top,
      left,
      width,
      height: box.height,
      tone: selected ? "selected" : pointed || focused ? "strong" : "quiet",
    });
  }
  return placed;
}

function startDrag(view: EditorView, event: DragEvent, pos: number) {
  const node = view.state.doc.nodeAt(pos);
  if (!node || !event.dataTransfer) return;
  const selection = NodeSelection.create(view.state.doc, pos);
  const slice = selection.content();
  const copied = view.serializeForClipboard(slice);
  event.dataTransfer.clearData();
  event.dataTransfer.setData("text/html", copied.dom.innerHTML);
  event.dataTransfer.setData("text/plain", copied.text);
  event.dataTransfer.effectAllowed = "move";
  const dom = blockDom(view, pos);
  if (dom) {
    const clone = dom.cloneNode(true);
    if (clone instanceof HTMLElement) {
      clone.style.margin = "0";
      clone.style.position = "absolute";
      clone.style.top = "-10000px";
      document.body.append(clone);
      event.dataTransfer.setDragImage(clone, 0, 0);
      const remove = () => {
        clone.remove();
        document.removeEventListener("drop", remove);
        document.removeEventListener("dragend", remove);
      };
      document.addEventListener("drop", remove);
      document.addEventListener("dragend", remove);
    }
  }
  view.dragging = { slice, move: true, node: selection } as typeof view.dragging;
  view.dispatch(view.state.tr.setSelection(selection));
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

function BlockBars({
  editor,
  frame,
  editingPos,
}: {
  editor: Editor;
  frame: RefObject<HTMLDivElement | null>;
  editingPos: number | null;
}) {
  const hoverRef = useRef<BarTarget[]>([]);
  const focusRef = useRef<BarTarget[]>([]);
  const pointerRef = useRef<number | null>(null);
  const [bars, setBars] = useState<Placed[]>([]);
  const [dragging, setDragging] = useState<number | null>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;

    const paint = () => {
      if (editor.isDestroyed || frame.current === null) return;
      const focused = readingFocused(editor);
      const nextFocus = focusBarChain(editor.state.doc, editor.state.selection);
      const selectedPos = editor.state.selection instanceof NodeSelection ? editor.state.selection.from : null;
      focusRef.current = nextFocus;
      setBars(
        placeBars(editor, frame.current, hoverRef.current, nextFocus, focused, pointerRef.current, selectedPos, editingPos),
      );
    };

    const onPointer = (event: PointerEvent) => {
      if (editor.isDestroyed) return;
      const target = event.target;
      if (target instanceof Element) {
        const bar = target.closest("[data-testid='block-bar']");
        if (bar instanceof HTMLElement) {
          const pos = Number(bar.dataset.pos);
          const known = hoverRef.current.some((item) => item.pos === pos)
            ? hoverRef.current
            : focusRef.current.some((item) => item.pos === pos)
              ? focusRef.current
              : hoverRef.current;
          hoverRef.current = known;
          pointerRef.current = pos;
          paint();
          return;
        }
      }
      const coords = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (!coords) {
        hoverRef.current = [];
        pointerRef.current = null;
        paint();
        return;
      }
      hoverRef.current = blockBarChain(editor.state.doc, coords.pos);
      pointerRef.current = null;
      paint();
    };

    paint();
    editor.on("transaction", paint);
    editor.on("selectionUpdate", paint);
    document.addEventListener("pointermove", onPointer);
    document.addEventListener("focusin", paint);
    document.addEventListener("focusout", paint);
    window.addEventListener("resize", paint);
    const scroller = scrollParent(editor.view.dom);
    scroller?.addEventListener("scroll", paint, { passive: true });
    const observer = new ResizeObserver(paint);
    observer.observe(editor.view.dom);
    return () => {
      editor.off("transaction", paint);
      editor.off("selectionUpdate", paint);
      document.removeEventListener("pointermove", onPointer);
      document.removeEventListener("focusin", paint);
      document.removeEventListener("focusout", paint);
      window.removeEventListener("resize", paint);
      scroller?.removeEventListener("scroll", paint);
      observer.disconnect();
    };
  }, [editor, frame, editingPos]);

  return (
    <div className={styles.layer}>
      {bars.map((bar) => (
        <div
          key={`${bar.depth}:${bar.pos}`}
          className={styles.bar}
          role="button"
          draggable
          aria-label={bar.nodeName === "statement" ? "Move statement" : "Move block"}
          data-testid="block-bar"
          data-bar-depth={bar.depth}
          data-pos={bar.pos}
          data-tone={bar.tone}
          data-dragging={dragging === bar.pos ? "true" : undefined}
          style={{ top: bar.top, left: bar.left, width: bar.width, height: bar.height }}
          onDragStart={(event) => {
            setDragging(bar.pos);
            startDrag(editor.view, event, bar.pos);
          }}
          onDragEnd={() => setDragging(null)}
          onClick={() => {
            const node = editor.state.doc.nodeAt(bar.pos);
            if (!node || editor.isDestroyed) return;
            editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, bar.pos)));
            editor.view.focus();
          }}
        >
          <span className={styles.ink} data-ink="" />
        </div>
      ))}
    </div>
  );
}

/** The editor and the bars share this frame, so a bar can sit in the margin beside the text. */
export function EditorFrame({
  editor,
  editingPos = null,
  onOpenLink,
  children,
}: {
  editor: Editor | null;
  editingPos?: number | null;
  onOpenLink?: (url: string) => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  return (
    <div className={styles.frame} ref={frame}>
      {editor ? <BlockBars editor={editor} frame={frame} editingPos={editingPos} /> : null}
      {editor ? <CommentChrome editor={editor} frame={frame} onOpenLink={onOpenLink} /> : null}
      {children}
    </div>
  );
}
