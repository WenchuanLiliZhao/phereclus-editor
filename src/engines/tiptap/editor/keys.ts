/**
 * The keys of the page.
 * A comment key, a footnote key, a formula key, and the keys of a block selection. A key that
 * lands in the formula source is left to that field.
 */

import { useEffect } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { handleEditorKey } from "../block/keys.ts";
import { addFootnote } from "../comment/footnote.ts";
import { addComment, commentTarget, requestFootnote } from "../comment/index.ts";
import { isImeKey } from "../shared/dom.ts";

export function usePageKeys(
  editor: Editor | null,
  insert: {
    mathKey: (event: KeyboardEvent) => boolean;
    mathEnter: (event: KeyboardEvent) => boolean;
    suppressSlashFocus: () => void;
    closeSlash: () => void;
    closeReference: () => void;
  },
) {
  useEffect(() => {
    if (!editor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isImeKey(event) && event.code === "KeyF" && event.altKey && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
        if (!addFootnote(editor)) return;
        event.preventDefault();
        event.stopPropagation();
        insert.suppressSlashFocus();
        insert.closeSlash();
        insert.closeReference();
        return;
      }
      if (
        !isImeKey(event) &&
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        editor.state.selection instanceof NodeSelection &&
        editor.state.selection.node.type.name === "footnote"
      ) {
        event.preventDefault();
        event.stopPropagation();
        requestFootnote(editor.state.selection.from, "source");
        return;
      }
      if (!isImeKey(event) && event.code === "KeyM" && event.altKey && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
        const pos = commentTarget(editor.state.doc, editor.state.selection);
        if (pos == null) return;
        event.preventDefault();
        event.stopPropagation();
        insert.suppressSlashFocus();
        insert.closeSlash();
        insert.closeReference();
        addComment(editor, pos);
        return;
      }
      if (insert.mathKey(event)) return;
      // The source field keeps its own keys. A character deleted there is a
      // character deleted in the source, including the character that empties it.
      if (event.target instanceof Element && event.target.closest("[data-testid='math-source']")) return;
      if (insert.mathEnter(event)) return;
      handleEditorKey(editor, event, { mention: false });
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor, insert.mathKey, insert.mathEnter, insert.suppressSlashFocus, insert.closeSlash, insert.closeReference]);
}
