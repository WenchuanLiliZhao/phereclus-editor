/**
 * The view of one figure.
 * An image shows the address the host published. A circle is drawn from its parameters.
 * A program is a frame. The host writes the compiled document into it, and the
 * frame reports its height. A program takes the cells of the sheet until a width is stored.
 * The bar beside the block moves it. The figure is not a drag source.
 * The right edge of the frame sets the width. The drag jumps between the stops,
 * and the lines of those stops stand only while the pointer is down.
 */

import type { Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { CIRCLE_KIND, circleTurns, drawCircle } from "./draw.ts";
import { applyFigureHeight } from "./frame.ts";
import {
  figureForm,
  figureWidthCss,
  figureWidthPx,
  type FigureForm,
  figureCellStops,
  implicitFigureCells,
  isFigureCellStop,
  rawFigureCells,
  snapFigureCells,
  FIGURE_SHEET_CELLS,
  widthToStore,
} from "./width.ts";

const UNREADABLE = "This figure cannot be read.";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function kindOf(node: ProseNode): string {
  return text(node.attrs.kind);
}

function shownCells(node: ProseNode): number {
  return isFigureCellStop(node.attrs.width) ? node.attrs.width : implicitFigureCells(figureForm(node.attrs.form));
}

function lengthOf(host: HTMLElement, name: string): number {
  const probe = document.createElement("div");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.height = "0";
  probe.style.pointerEvents = "none";
  probe.style.width = `var(${name})`;
  host.append(probe);
  const value = probe.getBoundingClientRect().width;
  probe.remove();
  return value;
}

type Drag = {
  pointerId: number;
  origin: number;
  cells: number;
  startX: number;
  col: number;
  gap: number;
  slop: number;
  handle: HTMLElement;
};

export function figureNodeView({
  node,
  editor,
  getPos,
}: {
  node: ProseNode;
  editor: Editor;
  getPos: () => number | undefined;
}) {
  const root = document.createElement("figure");
  root.dataset.figure = "";
  root.contentEditable = "false";

  let form: FigureForm = "builtin";
  let src = "";
  let kind = "";
  let shown = node;
  let observer: ResizeObserver | null = null;
  let drag: Drag | null = null;
  let caption: HTMLElement | null = null;

  const showMissing = (matter: HTMLElement, missing: boolean) => {
    const found = matter.querySelector("[data-figure-missing]");
    if (!missing) {
      found?.remove();
      return;
    }
    if (found instanceof HTMLElement) {
      found.textContent = UNREADABLE;
      return;
    }
    const note = document.createElement("p");
    note.dataset.figureMissing = "";
    note.textContent = UNREADABLE;
    matter.append(note);
  };

  const clearPlate = () => {
    observer?.disconnect();
    observer = null;
  };

  const drawPlate = (canvas: HTMLCanvasElement, current: ProseNode) => {
    const matter = canvas.parentElement;
    if (!(matter instanceof HTMLElement)) return;
    const turns = kindOf(current) === "" || kindOf(current) === CIRCLE_KIND ? circleTurns(current.attrs.params) : null;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (turns === null) {
      showMissing(matter, true);
      return;
    }
    showMissing(matter, false);
    if (width < 2 || height < 2) return;
    const ratio = window.devicePixelRatio || 1;
    const context = canvas.getContext("2d");
    if (!context) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = getComputedStyle(canvas);
    const ink = style.color;
    const axis = style.getPropertyValue("--color-border-darken").trim() || ink;
    drawCircle(context, width, height, turns, ink, axis);
  };

  const paintBox = (nextForm: FigureForm, cells: number) => {
    const implicit = cells === implicitFigureCells(nextForm);
    root.style.width = "";
    if (implicit) {
      root.style.maxWidth = "";
    } else {
      /* Departs from the spec. The sheet allows the nine cells or the twelve, and there is no third width. This caps the figure at the cell count the drag stopped on. The width stays that of the column, so a narrower sheet still narrows the figure. A rule inside the spec would keep the nine cells, or mark the figure to bleed and take the twelve. */
      root.style.maxWidth = figureWidthCss(cells);
    }
    if (implicit ? nextForm === "program" : cells === FIGURE_SHEET_CELLS) root.dataset.span = "bleed";
    else delete root.dataset.span;
  };

  const paintFromNode = (current: ProseNode) => {
    paintBox(figureForm(current.attrs.form), shownCells(current));
  };

  const clearGuides = () => {
    root.querySelector("[data-figure-guides]")?.remove();
  };

  const placeGuides = (cells: number) => {
    let layer: HTMLElement | null = root.querySelector("[data-figure-guides]");
    if (!(layer instanceof HTMLElement)) {
      const created = document.createElement("div");
      created.dataset.figureGuides = "";
      for (const stop of figureCellStops()) {
        const line = document.createElement("div");
        line.dataset.figureGuide = "";
        line.dataset.cells = String(stop);
        line.style.left = figureWidthCss(stop);
        created.append(line);
      }
      root.append(created);
      layer = created;
    }
    const matter = root.querySelector("[data-figure-matter]");
    if (matter instanceof HTMLElement) layer.style.height = `${matter.offsetHeight}px`;
    const lines = layer.querySelectorAll("[data-figure-guide]");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines.item(index);
      if (!(line instanceof HTMLElement)) continue;
      if (isFigureCellStop(cells) && line.dataset.cells === String(cells)) line.dataset.current = "";
      else delete line.dataset.current;
    }
  };

  const unlisten = (handle: HTMLElement) => {
    handle.removeEventListener("pointermove", onPointerMove);
    handle.removeEventListener("pointerup", onPointerUp);
    handle.removeEventListener("pointercancel", onPointerCancel);
    handle.removeEventListener("lostpointercapture", onLost);
  };

  const release = (handle: HTMLElement, pointerId: number) => {
    if (typeof handle.releasePointerCapture !== "function" || typeof handle.hasPointerCapture !== "function") return;
    if (!handle.hasPointerCapture(pointerId)) return;
    try {
      handle.releasePointerCapture(pointerId);
    } catch {
      /* The pointer has already been released. */
    }
  };

  const endDrag = (commit: boolean) => {
    const current = drag;
    if (!current) return;
    drag = null;
    window.removeEventListener("keydown", onKey, true);
    document.documentElement.removeAttribute("data-figure-resizing");
    delete root.dataset.resizing;
    clearGuides();
    unlisten(current.handle);
    release(current.handle, current.pointerId);
    if (commit) writeWidth(current.cells);
    else paintFromNode(shown);
  };

  const writeWidth = (cells: number) => {
    const pos = getPos();
    if (pos == null || editor.isDestroyed) {
      paintFromNode(shown);
      return;
    }
    const current = editor.state.doc.nodeAt(pos);
    if (!current || current.type.name !== "figure") {
      paintFromNode(shown);
      return;
    }
    const next = widthToStore(figureForm(current.attrs.form), cells);
    const stored = isFigureCellStop(current.attrs.width) ? current.attrs.width : null;
    if (next === stored) {
      paintFromNode(current);
      return;
    }
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, width: next }));
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const moved = event.clientX - drag.startX;
    let next = drag.origin;
    if (Math.abs(moved) >= drag.slop && drag.col > 0) {
      const raw = rawFigureCells(figureWidthPx(drag.origin, drag.col, drag.gap) + moved, drag.col, drag.gap);
      next = snapFigureCells(raw, drag.cells);
    }
    drag.cells = next;
    paintBox(figureForm(shown.attrs.form), next);
    placeGuides(next);
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    endDrag(true);
  };

  const onPointerCancel = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    endDrag(false);
  };

  const onLost = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const pointerId = event.pointerId;
    queueMicrotask(() => {
      if (!drag || drag.pointerId !== pointerId) return;
      endDrag(false);
    });
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    endDrag(false);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || drag || !editor.isEditable) return;
    if (!(event.target instanceof Element)) return;
    const handle = event.target.closest("[data-figure-resize]");
    if (!(handle instanceof HTMLElement) || !root.contains(handle)) return;
    event.preventDefault();
    event.stopPropagation();
    drag = {
      pointerId: event.pointerId,
      origin: shownCells(shown),
      cells: shownCells(shown),
      startX: event.clientX,
      col: lengthOf(root, "--article-col"),
      gap: lengthOf(root, "--article-gap"),
      slop: lengthOf(root, "--sp-1"),
      handle,
    };
    root.dataset.resizing = "";
    document.documentElement.setAttribute("data-figure-resizing", "");
    placeGuides(drag.cells);
    if (typeof handle.setPointerCapture === "function") {
      try {
        handle.setPointerCapture(event.pointerId);
      } catch {
        /* The view has no pointer to capture, and the drag still follows the events the handle receives. */
      }
    }
    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerCancel);
    handle.addEventListener("lostpointercapture", onLost);
    window.addEventListener("keydown", onKey, true);
  };

  const build = (current: ProseNode) => {
    clearPlate();
    form = figureForm(current.attrs.form);
    src = text(current.attrs.src);
    kind = kindOf(current);
    root.dataset.form = form;
    if (src === "") delete root.dataset.src;
    else root.dataset.src = src;
    root.replaceChildren();
    const matter = document.createElement("div");
    matter.dataset.figureMatter = "";
    if (form === "image") {
      const image = document.createElement("img");
      image.dataset.figureImage = "";
      image.alt = "";
      image.draggable = false;
      image.hidden = true;
      matter.append(image);
    } else if (form === "program") {
      matter.dataset.inset = "holder";
      const frame = document.createElement("iframe");
      frame.dataset.figureFrame = "";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.referrerPolicy = "no-referrer";
      frame.title = "Figure";
      matter.append(frame);
      const note = document.createElement("p");
      note.dataset.figureMissing = "";
      note.hidden = true;
      note.textContent = UNREADABLE;
      matter.append(note);
    } else {
      const canvas = document.createElement("canvas");
      canvas.dataset.figurePlate = "";
      matter.append(canvas);
      const draw = () => drawPlate(canvas, shown);
      draw();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(draw);
        observer.observe(canvas);
      }
    }
    const handle = document.createElement("div");
    handle.dataset.figureResize = "";
    matter.append(handle);
    matter.contentEditable = "false";
    const written = document.createElement("figcaption");
    written.dataset.figureCaption = "";
    written.contentEditable = "true";
    caption = written;
    root.append(matter, written);
    paintBox(form, shownCells(current));
  };

  const apply = (current: ProseNode) => {
    shown = current;
    const nextForm = figureForm(current.attrs.form);
    const nextSrc = text(current.attrs.src);
    const nextKind = kindOf(current);
    if (nextForm !== form || nextSrc !== src || nextKind !== kind || root.childElementCount === 0) {
      if (drag) endDrag(false);
      build(current);
      return;
    }
    if (!drag) paintBox(nextForm, shownCells(current));
    if (nextForm === "builtin") {
      const canvas = root.querySelector("[data-figure-plate]");
      if (canvas instanceof HTMLCanvasElement) drawPlate(canvas, current);
    }
  };

  const onMessage = (event: MessageEvent) => {
    const frame = root.querySelector("[data-figure-frame]");
    if (frame instanceof HTMLIFrameElement) applyFigureHeight(frame, event);
  };
  window.addEventListener("message", onMessage);
  root.addEventListener("pointerdown", onPointerDown);

  apply(node);
  if (!caption) throw new Error("The figure has no caption.");
  const contentDOM = caption;

  return {
    dom: root,
    contentDOM,
    update(current: ProseNode) {
      if (current.type.name !== "figure") return false;
      const nextForm = figureForm(current.attrs.form);
      const nextSrc = text(current.attrs.src);
      const nextKind = kindOf(current);
      if (nextForm !== form || nextSrc !== src || nextKind !== kind) return false;
      apply(current);
      return true;
    },
    ignoreMutation(mutation: { target: Node }) {
      const target = mutation.target;
      if (!(target instanceof Node)) return true;
      const host: Node = contentDOM;
      if (target === host) return false;
      return !host.contains(target);
    },
    /* A gesture on the plate stays with the drawing. The bar beside the block is outside this node, and that bar is what moves the block. The right edge sets the width. The caption is the text of the figure, and its events stay with the editor. */
    stopEvent(event: Event) {
      const target = event.target;
      if (!(target instanceof Node)) return false;
      const matter = root.querySelector("[data-figure-matter]");
      return matter instanceof HTMLElement && matter.contains(target);
    },
    destroy() {
      endDrag(false);
      window.removeEventListener("message", onMessage);
      root.removeEventListener("pointerdown", onPointerDown);
      clearPlate();
    },
  };
}
