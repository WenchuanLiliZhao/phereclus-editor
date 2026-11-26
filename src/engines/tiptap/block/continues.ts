/**
 * The paragraph that continues a preceding block.
 * Backspace marks a paragraph that has text as a continuation, and Enter clears that mark.
 */

import { Extension, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";

/* The blocks a paragraph may continue, and the parents that indent their paragraphs. */
const PRECEDING_BLOCKS: ReadonlySet<string> = new Set([
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "codeBlock",
  "statement",
  "environment",
]);

const CONTINUATION_PARENTS: ReadonlySet<string> = new Set(["doc", "statement", "environment", "blockquote"]);

/* The paragraph under the caret when the key applies. */
function continuation(state: EditorState): { pos: number; continues: boolean; written: boolean } | null {
  const selection = state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parentOffset !== 0 || at.depth < 1) return null;
  const parent = at.node(at.depth - 1);
  if (!CONTINUATION_PARENTS.has(parent.type.name)) return null;
  const index = at.index(at.depth - 1);
  if (index < 1) return null;
  const previous = parent.child(index - 1);
  if (!PRECEDING_BLOCKS.has(previous.type.name)) return null;
  return {
    pos: at.before(),
    continues: at.parent.attrs.continues === true,
    written: at.parent.textContent.length > 0,
  };
}

/* Writes the mark as its own undo step, and closes the event so a later key is undone on its own. */
function setContinues(editor: Editor, continues: boolean): boolean {
  const found = continuation(editor.state);
  if (!found || found.continues === continues) return false;
  const tr = closeHistory(editor.state.tr);
  const node = tr.doc.nodeAt(found.pos);
  if (!node || node.type.name !== "paragraph") return false;
  tr.setNodeMarkup(found.pos, undefined, { ...node.attrs, continues });
  editor.view.dispatch(tr);
  editor.view.dispatch(closeHistory(editor.state.tr));
  return true;
}

/* Enter and Backspace run before the keymap that splits a block and joins backward.
   The dispatch is direct: commands.command dispatches even when a command returns
   false, and that would take Enter from the keymap. Backspace on a continuation
   returns false, so the join still happens. ProseMirror does not call a keymap
   while an input method is composing. */
export const ParagraphContinues = Extension.create({
  name: "paragraphContinues",
  priority: 1100,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          continues: {
            default: false,
            keepOnSplit: false,
            parseHTML: (element) => element.getAttribute("data-continues") === "true",
            renderHTML: (attributes) => (attributes.continues ? { "data-continues": "true" } : {}),
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const found = continuation(this.editor.state);
        if (!found || !found.continues) return false;
        return setContinues(this.editor, false);
      },
      Backspace: () => {
        const found = continuation(this.editor.state);
        if (!found || found.continues || !found.written) return false;
        return setContinues(this.editor, true);
      },
    };
  },
});
