/**
 * The figure block.
 * An image stores the name of a directory beside the page. A circle stores its
 * parameters, and the editor draws it. A program stores the name of a directory
 * beside the page; the shell compiles it, and a frame runs it.
 * The bar beside the block moves it. The figure is not a drag source, so a
 * gesture on the plate stays with the drawing.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import { figureSourcesPlugin } from "./sources.ts";
import { figureNodeView } from "./view.ts";
import { isFigureCellStop } from "./width.ts";
import "./figure.scss";

export { CIRCLE_KIND, DEFAULT_TURNS } from "./draw.ts";
export { publishFigureSources, type FigureProgram, type FigureSources } from "./sources.ts";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function formName(value: unknown): "image" | "program" | "builtin" {
  if (value === "image" || value === "program") return value;
  return "builtin";
}

function widthFrom(raw: string | null): number | null {
  if (raw === null || raw === "") return null;
  const value = Number(raw);
  return isFigureCellStop(value) ? value : null;
}

function paramsFrom(raw: string | null): Record<string, unknown> {
  if (raw === null || raw === "") return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

const Figure = Node.create({
  name: "figure",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      form: {
        default: "builtin",
        parseHTML: (element) => formName(element.getAttribute("data-form")),
        renderHTML: (attributes) => ({ "data-form": formName(attributes.form) }),
      },
      src: {
        default: "",
        parseHTML: (element) => text(element.getAttribute("data-src")),
        renderHTML: (attributes) => (text(attributes.src) === "" ? {} : { "data-src": text(attributes.src) }),
      },
      caption: {
        default: "",
        parseHTML: (element) => text(element.getAttribute("data-caption")),
        renderHTML: (attributes) =>
          text(attributes.caption) === "" ? {} : { "data-caption": text(attributes.caption) },
      },
      kind: {
        default: "circle",
        parseHTML: (element) => text(element.getAttribute("data-kind")) || "circle",
        renderHTML: (attributes) => ({ "data-kind": text(attributes.kind) || "circle" }),
      },
      params: {
        default: {},
        parseHTML: (element) => paramsFrom(element.getAttribute("data-params")),
        renderHTML: (attributes) => {
          const params = attributes.params;
          if (typeof params !== "object" || params === null || Array.isArray(params)) return {};
          if (Object.keys(params).length === 0) return {};
          return { "data-params": JSON.stringify(params) };
        },
      },
      width: {
        default: null,
        parseHTML: (element) => widthFrom(element.getAttribute("data-width")),
        renderHTML: (attributes) => (isFigureCellStop(attributes.width) ? { "data-width": String(attributes.width) } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "figure[data-figure]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["figure", mergeAttributes(HTMLAttributes, { "data-figure": "" })];
  },

  addProseMirrorPlugins() {
    return [figureSourcesPlugin()];
  },
});

const FigureEditor = Figure.extend({
  addNodeView() {
    return figureNodeView;
  },
});

export const spec = {
  name: "figure",
  extension: Figure,
  editorExtension: FigureEditor,
};
