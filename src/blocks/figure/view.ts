/**
 * The view of one figure.
 * An image shows the address the host published. A circle is drawn from its parameters.
 * A program is a frame. The host writes the compiled document into it, and the
 * frame reports its height. The plate of a program takes the twelve cells.
 * The bar beside the block moves it. The figure is not a drag source.
 */

import type { Node as ProseNode } from "@tiptap/pm/model";
import { CIRCLE_KIND, circleTurns, drawCircle } from "./draw.ts";
import { applyFigureHeight } from "./frame.ts";

const UNREADABLE = "This figure cannot be read.";

type FigureForm = "image" | "program" | "builtin";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function formOf(node: ProseNode): FigureForm {
  if (node.attrs.form === "image") return "image";
  if (node.attrs.form === "program") return "program";
  return "builtin";
}

function kindOf(node: ProseNode): string {
  return text(node.attrs.kind);
}

export function figureNodeView({ node }: { node: ProseNode }) {
  const root = document.createElement("figure");
  root.dataset.figure = "";
  root.contentEditable = "false";

  let form = "";
  let src = "";
  let kind = "";
  let shown = node;
  let observer: ResizeObserver | null = null;

  const captionOf = (current: ProseNode): string => text(current.attrs.caption);

  const setCaption = (current: ProseNode) => {
    const caption = captionOf(current);
    const found = root.querySelector("[data-figure-caption]");
    if (caption === "") {
      found?.remove();
      return;
    }
    const element = found instanceof HTMLElement ? found : document.createElement("figcaption");
    if (found instanceof HTMLElement) {
      element.textContent = caption;
      return;
    }
    element.dataset.figureCaption = "";
    element.textContent = caption;
    root.append(element);
  };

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

  const build = (current: ProseNode) => {
    clearPlate();
    form = formOf(current);
    src = text(current.attrs.src);
    kind = kindOf(current);
    root.dataset.form = form;
    if (src === "") delete root.dataset.src;
    else root.dataset.src = src;
    if (form === "program") root.dataset.span = "bleed";
    else delete root.dataset.span;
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
    root.append(matter);
    setCaption(current);
  };

  const apply = (current: ProseNode) => {
    shown = current;
    const nextForm = formOf(current);
    const nextSrc = text(current.attrs.src);
    const nextKind = kindOf(current);
    if (nextForm !== form || nextSrc !== src || nextKind !== kind || root.childElementCount === 0) {
      build(current);
      return;
    }
    setCaption(current);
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

  apply(node);

  return {
    dom: root,
    update(current: ProseNode) {
      if (current.type.name !== "figure") return false;
      apply(current);
      return true;
    },
    ignoreMutation() {
      return true;
    },
    /* A gesture on the plate stays with the drawing. The bar beside the block is outside this node, and that bar is what moves the block. */
    stopEvent(event: Event) {
      const frame = root.querySelector("[data-figure-frame]");
      return frame instanceof HTMLElement && event.target instanceof Node && (event.target === frame || frame.contains(event.target));
    },
    destroy() {
      window.removeEventListener("message", onMessage);
      clearPlate();
    },
  };
}
