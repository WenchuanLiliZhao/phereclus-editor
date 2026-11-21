/**
 * The addresses a host publishes for one editor.
 * An image receives a data URL. A program receives the script and the style
 * the shell compiled, and the stylesheet of the page, written into the frame.
 * The map is not part of the document, and it is not an undo step.
 * The block does not read the folder.
 */

import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { figureSrcdoc } from "./frame.ts";

export type FigureProgram = { script: string; css: string };

/** Addresses of the figures on the open page. `settled` is false until the host has read them. */
export type FigureSources = {
  settled: boolean;
  urls: ReadonlyMap<string, string>;
  programs: ReadonlyMap<string, FigureProgram>;
  sheet: string;
};

export const figureSourcesKey = new PluginKey<FigureSources>("figureSources");

const empty: FigureSources = { settled: false, urls: new Map(), programs: new Map(), sheet: "" };

function samePrograms(left: ReadonlyMap<string, FigureProgram>, right: ReadonlyMap<string, FigureProgram>): boolean {
  if (left.size !== right.size) return false;
  for (const [src, program] of left) {
    const other = right.get(src);
    if (!other || other.script !== program.script || other.css !== program.css) return false;
  }
  return true;
}

function same(left: FigureSources, right: FigureSources): boolean {
  if (left.settled !== right.settled || left.sheet !== right.sheet || left.urls.size !== right.urls.size) return false;
  for (const [src, url] of left.urls) {
    if (right.urls.get(src) !== url) return false;
  }
  return samePrograms(left.programs, right.programs);
}

function paintImages(view: EditorView, sources: FigureSources): void {
  const nodes = view.dom.querySelectorAll("[data-figure][data-form='image']");
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes.item(index);
    if (!(node instanceof HTMLElement)) continue;
    const image = node.querySelector("[data-figure-image]");
    if (!(image instanceof HTMLImageElement)) continue;
    const missing = node.querySelector("[data-figure-missing]");
    const url = sources.urls.get(node.dataset.src ?? "");
    if (!sources.settled) {
      image.hidden = true;
      if (missing instanceof HTMLElement) missing.hidden = true;
      continue;
    }
    if (url) {
      if (image.getAttribute("src") !== url) image.src = url;
      image.hidden = false;
      if (missing instanceof HTMLElement) missing.hidden = true;
    } else {
      image.removeAttribute("src");
      image.hidden = true;
      if (missing instanceof HTMLElement) missing.hidden = false;
    }
  }
}

function tokenOf(sources: FigureSources, program: FigureProgram): string {
  return `${sources.sheet.length}:${program.css.length}:${program.script.length}:${program.script.slice(0, 24)}`;
}

function paintPrograms(view: EditorView, sources: FigureSources): void {
  const nodes = view.dom.querySelectorAll("[data-figure][data-form='program']");
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes.item(index);
    if (!(node instanceof HTMLElement)) continue;
    const frame = node.querySelector("[data-figure-frame]");
    if (!(frame instanceof HTMLIFrameElement)) continue;
    const missing = node.querySelector("[data-figure-missing]");
    const program = sources.programs.get(node.dataset.src ?? "");
    if (!sources.settled) {
      if (missing instanceof HTMLElement) missing.hidden = true;
      continue;
    }
    if (!program) {
      frame.removeAttribute("srcdoc");
      delete frame.dataset.compiled;
      if (missing instanceof HTMLElement) missing.hidden = false;
      continue;
    }
    const token = tokenOf(sources, program);
    if (frame.dataset.compiled !== token) {
      frame.srcdoc = figureSrcdoc(sources.sheet, program.css, program.script);
      frame.dataset.compiled = token;
    }
    if (missing instanceof HTMLElement) missing.hidden = true;
  }
}

function paint(view: EditorView): void {
  const sources = figureSourcesKey.getState(view.state) ?? empty;
  paintImages(view, sources);
  paintPrograms(view, sources);
}

export function figureSourcesPlugin(): Plugin<FigureSources> {
  return new Plugin<FigureSources>({
    key: figureSourcesKey,
    state: {
      init: () => empty,
      apply(tr, value) {
        const next = tr.getMeta(figureSourcesKey) as FigureSources | undefined;
        return next ?? value;
      },
    },
    view: (editorView) => {
      paint(editorView);
      return {
        update: (view) => {
          paint(view);
        },
      };
    },
  });
}

/** Publishes the addresses. An unchanged map is not a transaction. */
export function publishFigureSources(editor: Editor, sources: FigureSources): void {
  const current = figureSourcesKey.getState(editor.state);
  if (current && same(current, sources)) return;
  editor.view.dispatch(editor.state.tr.setMeta(figureSourcesKey, sources));
}
