/**
 * The preview of a formula.
 * It is a decoration, not a step in the document, so it is not saved and it is not undone.
 */

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { isMath } from "./index.ts";

export const previewKey = new PluginKey<Preview | null>("mathPreview");

type Preview = { pos: number; latex: string };

type PreviewMeta = { pos: number; latex: string } | { clear: true };

function mapPreview(tr: Transaction, value: Preview | null): Preview | null {
  if (!value) return null;
  const mapped = tr.mapping.mapResult(value.pos, 1);
  if (mapped.deleted) return null;
  const node = tr.doc.nodeAt(mapped.pos);
  if (!isMath(node)) return null;
  return { pos: mapped.pos, latex: value.latex };
}

const previewPlugin = new Plugin<Preview | null>({
  key: previewKey,
  state: {
    init: () => null,
    apply(tr, value) {
      const meta = tr.getMeta(previewKey) as PreviewMeta | undefined;
      if (meta && "clear" in meta) return null;
      if (meta && "latex" in meta) {
        const node = tr.doc.nodeAt(meta.pos);
        if (!isMath(node)) return null;
        return { pos: meta.pos, latex: meta.latex };
      }
      if (!value) return null;
      if (!tr.docChanged && tr.mapping.maps.length === 0) return value;
      return mapPreview(tr, value);
    },
  },
  props: {
    decorations(state) {
      const preview = previewKey.getState(state);
      if (!preview) return null;
      const node = state.doc.nodeAt(preview.pos);
      if (!isMath(node)) return null;
      return DecorationSet.create(state.doc, [
        Decoration.node(preview.pos, preview.pos + node.nodeSize, {}, { latex: preview.latex }),
      ]);
    },
  },
});

export const MathPreview = Extension.create({
  name: "mathPreview",
  addProseMirrorPlugins() {
    return [previewPlugin];
  },
});

export function showPreview(view: EditorView, pos: number, latex: string) {
  const tr = view.state.tr.setMeta(previewKey, { pos, latex }).setMeta("addToHistory", false);
  view.dispatch(tr);
}

export function clearPreview(view: EditorView) {
  if (!previewKey.getState(view.state)) return;
  const tr = view.state.tr.setMeta(previewKey, { clear: true }).setMeta("addToHistory", false);
  view.dispatch(tr);
}

export function previewAt(state: EditorState): Preview | null {
  return previewKey.getState(state) ?? null;
}
