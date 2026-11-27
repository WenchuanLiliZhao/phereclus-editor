/**
 * The circle parameters, and the figures page of the styles notebook.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { checkDoc } from "../../document/check.ts";
import type { DocNode } from "../../document/node.ts";
import { upgradeFigures } from "../../engines/tiptap/index.ts";
import { storedJSON, tiptapExtensions } from "../../engines/tiptap/schema/index.ts";
import { circleTurns } from "./draw.ts";
import { publishFigureSources } from "./sources.ts";
import {
  FIGURE_CELLS_MAX,
  FIGURE_CELLS_MIN,
  FIGURE_READING_CELLS,
  FIGURE_SHEET_CELLS,
  figureCellStops,
  figureWidthCss,
  figureWidthPx,
  isFigureCellStop,
  rawFigureCells,
  snapFigureCells,
  widthToStore,
} from "./width.ts";

const page = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures/workspace/styleN0tebook0ddddddd/figuresPage00000ggggg/body.json",
);

describe("figure", () => {
  test("a circle of another version is refused, and a missing record is the eighth of a turn", () => {
    expect(circleTurns(undefined)).toBe(0.125);
    expect(circleTurns({ version: 1, turns: 0.25 })).toBe(0.25);
    expect(circleTurns({ version: 2, turns: 0.25 })).toBeNull();
    expect(circleTurns({ turns: Number.NaN })).toBeNull();
  });

  test("the figures page matches the editor schema and is stored as written", () => {
    const doc = JSON.parse(readFileSync(page, "utf8")).doc as DocNode;
    expect(checkDoc(doc)).toBeNull();
    const element = document.createElement("div");
    document.body.append(element);
    const editor = new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content: doc as JSONContent });
    expect(storedJSON(editor)).toEqual(doc);
    const url = "data:image/svg+xml;base64,PHN2Zy8+";
    publishFigureSources(editor, {
      settled: true,
      urls: new Map([["rightAngle000aaaaaaaa", url]]),
      programs: new Map([["particlePath00bbbbbbb", { script: "void 0;", css: ".figure{color:red}" }]]),
      sheet: ":root{--color-bg-primary:white}",
    });
    const image = editor.view.dom.querySelector("[data-figure-image]");
    expect(image).toBeInstanceOf(HTMLImageElement);
    expect(image instanceof HTMLImageElement && image.getAttribute("src")).toBe(url);
    expect(image instanceof HTMLImageElement && image.hidden).toBe(false);
    const frame = editor.view.dom.querySelector("[data-figure][data-span='bleed'] [data-figure-frame]");
    expect(frame).toBeInstanceOf(HTMLIFrameElement);
    expect(frame instanceof HTMLIFrameElement && frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame instanceof HTMLIFrameElement && frame.getAttribute("srcdoc")).toContain("void 0;");
    expect(frame instanceof HTMLIFrameElement && (frame.getAttribute("srcdoc") ?? "")).not.toContain("allow-same-origin");
    editor.destroy();
    element.remove();
  });

  test("the caption is a paragraph of inline content, and Enter leaves it", () => {
    const view = mount({ form: "image", src: "plate", caption: "Angle" });
    const written = view.figure.querySelector("[data-figure-caption]");
    expect(written?.textContent).toBe("Angle");
    expect(() => view.editor.schema.node("figcaption", null, [view.editor.schema.node("paragraph")])).toThrow();
    const formula = view.editor.schema.node("figcaption", null, [view.editor.schema.node("inlineMath", { latex: "t" })]);
    expect(formula.type.name).toBe("figcaption");
    let at = 0;
    view.editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "figcaption") {
        at = pos + 1;
        return false;
      }
    });
    view.editor.commands.insertContentAt(at, "X");
    expect(storedJSON(view.editor).content?.[0]?.content?.[0]).toEqual({
      type: "figcaption",
      content: [{ type: "text", text: "XAngle" }],
    });
    view.editor.commands.setTextSelection(at + 1);
    const entered = view.editor.view.someProp("handleKeyDown", (handle) =>
      handle(view.editor.view, new KeyboardEvent("keydown", { key: "Enter" })),
    );
    expect(entered).toBe(true);
    expect(view.editor.state.selection.$from.parent.type.name).toBe("paragraph");
    view.destroy();
  });

  test("a stored caption string becomes the figcaption", () => {
    const upgraded = upgradeFigures({
      type: "doc",
      content: [
        {
          type: "figure",
          attrs: { form: "image", src: "plate", caption: "Angle" },
        },
      ],
    });
    expect(upgraded.content?.[0]).toEqual({
      type: "figure",
      attrs: { form: "image", src: "plate" },
      content: [{ type: "figcaption", content: [{ type: "text", text: "Angle" }] }],
    });
    expect(upgradeFigures(upgraded)).toEqual(upgraded);
  });
});

const COL = 50;
const GAP = 10;

function figureContent(attrs: Record<string, unknown>): JSONContent {
  const caption = typeof attrs.caption === "string" ? attrs.caption : "";
  const rest = { ...attrs };
  delete rest.caption;
  const figcaption: JSONContent =
    caption === "" ? { type: "figcaption" } : { type: "figcaption", content: [{ type: "text", text: caption }] };
  const node: JSONContent = { type: "figure", content: [figcaption] };
  if (Object.keys(rest).length > 0) node.attrs = rest;
  return node;
}

function mount(attrs: Record<string, unknown>) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: tiptapExtensions({ nodeViews: true }),
    content: { type: "doc", content: [figureContent(attrs)] },
  });
  const figure = editor.view.dom.querySelector("[data-figure]");
  if (!(figure instanceof HTMLElement)) throw new Error("The figure was not drawn.");
  return {
    editor,
    figure,
    destroy() {
      editor.destroy();
      element.remove();
    },
  };
}

function gridBox(width: string): DOMRect | null {
  if (width === "var(--article-col)") return new DOMRect(0, 0, COL, 0);
  if (width === "var(--article-gap)") return new DOMRect(0, 0, GAP, 0);
  if (width === "var(--sp-1)") return new DOMRect(0, 0, 4, 0);
  return null;
}

function press(target: Element, type: string, clientX: number) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX, pointerId: 1, button: 0 }));
}

describe("figure width", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.removeAttribute("data-figure-resizing");
  });

  test("a missing width leaves an image on the reading and a program on the sheet", () => {
    const image = mount({ form: "image", src: "plate", caption: "A right angle." });
    expect(image.figure.style.width).toBe("");
    expect(image.figure.hasAttribute("data-span")).toBe(false);
    expect(image.figure.querySelector("[data-figure-resize]")).toBeInstanceOf(HTMLElement);
    expect(storedJSON(image.editor).content?.[0]).toEqual({
      type: "figure",
      attrs: { form: "image", src: "plate" },
      content: [{ type: "figcaption", content: [{ type: "text", text: "A right angle." }] }],
    });
    image.destroy();

    const program = mount({ form: "program", src: "path", caption: "A path." });
    expect(program.figure.style.width).toBe("");
    expect(program.figure.getAttribute("data-span")).toBe("bleed");
    expect(storedJSON(program.editor).content?.[0]?.attrs?.width).toBeUndefined();
    program.destroy();
  });

  test("a stored stop is kept, and a count off the stops is dropped", () => {
    const kept = mount({ form: "image", src: "plate", caption: "A right angle.", width: FIGURE_CELLS_MIN });
    expect(kept.figure.style.width).toBe("");
    expect(kept.figure.style.maxWidth).toBe(figureWidthCss(FIGURE_CELLS_MIN));
    expect(kept.figure.hasAttribute("data-span")).toBe(false);
    expect(storedJSON(kept.editor).content?.[0]?.attrs?.width).toBe(FIGURE_CELLS_MIN);
    kept.destroy();

    const sheet = mount({ form: "image", src: "plate", caption: "A right angle.", width: FIGURE_SHEET_CELLS });
    expect(sheet.figure.style.width).toBe("");
    expect(sheet.figure.style.maxWidth).toBe(figureWidthCss(FIGURE_SHEET_CELLS));
    expect(sheet.figure.getAttribute("data-span")).toBe("bleed");
    expect(storedJSON(sheet.editor).content?.[0]?.attrs?.width).toBe(FIGURE_SHEET_CELLS);
    sheet.destroy();

    const dropped = mount({ form: "builtin", kind: "circle", width: FIGURE_CELLS_MAX + 1, params: { version: 1, turns: 0.125 } });
    expect(dropped.figure.style.width).toBe("");
    expect(storedJSON(dropped.editor).content?.[0]?.attrs?.width).toBeUndefined();
    dropped.destroy();
  });

  test("dragging the right edge snaps to a stop, draws the guides, and writes one width", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return gridBox(this.style.width) ?? new DOMRect(0, 0, this.hasAttribute("data-figure") ? 800 : 0, this.hasAttribute("data-figure") ? 80 : 0);
    });
    const view = mount({ form: "builtin", kind: "circle", params: { version: 1, turns: 0.125 }, caption: "A point." });
    const handle = view.figure.querySelector("[data-figure-resize]");
    if (!(handle instanceof HTMLElement)) throw new Error("The figure has no resize edge.");
    press(handle, "pointerdown", 0);
    const guides = view.figure.querySelectorAll("[data-figure-guide]");
    expect(guides).toHaveLength(figureCellStops().length);
    const origin = FIGURE_READING_CELLS;
    const current = view.figure.querySelector("[data-figure-guide][data-current]");
    if (isFigureCellStop(origin)) expect(current?.getAttribute("data-cells")).toBe(String(origin));
    else expect(current).toBeNull();
    expect(document.documentElement.hasAttribute("data-figure-resizing")).toBe(true);
    for (const stop of figureCellStops()) {
      const line = view.figure.querySelector(`[data-figure-guide][data-cells="${stop}"]`);
      expect(line instanceof HTMLElement && line.style.left).toBe(figureWidthCss(stop));
    }
    const delta = 80;
    const next = snapFigureCells(rawFigureCells(figureWidthPx(origin, COL, GAP) + delta, COL, GAP), origin);
    press(handle, "pointermove", delta);
    const shown = next === origin ? "" : figureWidthCss(next);
    expect(view.figure.style.width).toBe("");
    expect(view.figure.style.maxWidth).toBe(shown);
    expect(view.figure.querySelector("[data-figure-guide][data-current]")?.getAttribute("data-cells")).toBe(String(next));
    press(handle, "pointerup", delta);
    expect(view.figure.querySelector("[data-figure-guides]")).toBeNull();
    expect(document.documentElement.hasAttribute("data-figure-resizing")).toBe(false);
    expect(storedJSON(view.editor).content?.[0]?.attrs?.width).toBe(widthToStore("builtin", next) ?? undefined);
    view.destroy();
  });

  test("escape restores the width and a later release writes nothing", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return gridBox(this.style.width) ?? new DOMRect(0, 0, this.hasAttribute("data-figure") ? 800 : 0, this.hasAttribute("data-figure") ? 80 : 0);
    });
    const view = mount({ form: "program", src: "path", caption: "A path." });
    const handle = view.figure.querySelector("[data-figure-resize]");
    if (!(handle instanceof HTMLElement)) throw new Error("The figure has no resize edge.");
    press(handle, "pointerdown", 400);
    press(handle, "pointermove", 400 - 80);
    const next = snapFigureCells(rawFigureCells(figureWidthPx(FIGURE_SHEET_CELLS, COL, GAP) - 80, COL, GAP), FIGURE_SHEET_CELLS);
    expect(view.figure.style.width).toBe("");
    expect(view.figure.style.maxWidth).toBe(next === FIGURE_SHEET_CELLS ? "" : figureWidthCss(next));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(view.figure.style.width).toBe("");
    expect(view.figure.getAttribute("data-span")).toBe("bleed");
    expect(view.figure.querySelector("[data-figure-guides]")).toBeNull();
    press(handle, "pointerup", 400 - 80);
    expect(storedJSON(view.editor).content?.[0]?.attrs?.width).toBeUndefined();
    view.destroy();
  });
});
