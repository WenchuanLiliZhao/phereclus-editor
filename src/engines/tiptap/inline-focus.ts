/**
 * The focus of an inline atom or of inline code.
 * An atom draws no caret, so the node the cursor has landed on is marked.
 * Inline code is a mark. While the caret is in that mark, the mark is marked
 * the same way. A selected block is left alone.
 */

import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const focusKey = new PluginKey("inlineFocus");

/** The class the stylesheet rings. It is not stored in the document. */
export const inlineFocusClass = "inline-focus";

function codeHost(view: EditorView): HTMLElement | null {
  const selection = view.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  const type = view.state.schema.marks.code;
  if (!type) return null;
  const at = selection.$from;
  const before = at.nodeBefore;
  const after = at.nodeAfter;
  const beforeCode = before?.isText === true && type.isInSet(before.marks) !== undefined;
  const afterCode = after?.isText === true && type.isInSet(after.marks) !== undefined;
  if (!beforeCode && !afterCode) return null;
  const probe = afterCode ? at.pos + 1 : at.pos - 1;
  const found = view.domAtPos(probe);
  const base = found.node instanceof Element ? found.node : found.node.parentElement;
  const code = base?.closest("code");
  if (!(code instanceof HTMLElement) || !view.dom.contains(code)) return null;
  return code;
}

function focusTarget(view: EditorView): HTMLElement | null {
  const selection = view.state.selection;
  if (selection instanceof NodeSelection && selection.node.isInline) {
    const dom = view.nodeDOM(selection.from);
    return dom instanceof HTMLElement ? dom : null;
  }
  return codeHost(view);
}

export const InlineFocus = Extension.create({
  name: "inlineFocus",

  addProseMirrorPlugins() {
    let current: HTMLElement | null = null;
    const paint = (view: EditorView) => {
      const next = focusTarget(view);
      if (next === current) {
        if (next && !next.classList.contains(inlineFocusClass)) next.classList.add(inlineFocusClass);
        return;
      }
      current?.classList.remove(inlineFocusClass);
      next?.classList.add(inlineFocusClass);
      current = next;
    };
    return [
      new Plugin({
        key: focusKey,
        view(editorView) {
          paint(editorView);
          return {
            update(view) {
              paint(view);
            },
            destroy() {
              current?.classList.remove(inlineFocusClass);
              current = null;
            },
          };
        },
      }),
    ];
  },
});
