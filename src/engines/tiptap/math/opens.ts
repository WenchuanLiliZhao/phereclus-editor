/**
 * The paragraph that continues a block formula.
 * Enter opens it, and Backspace closes it or selects the formula.
 * ArrowDown on a selected block formula moves the selection downward and adds nothing.
 */

import { Extension, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";

function continuation(state: EditorState): { pos: number; opens: boolean } | null {
  const selection = state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parentOffset !== 0 || at.depth < 1) return null;
  const index = at.index(at.depth - 1);
  if (index < 1) return null;
  const previous = at.node(at.depth - 1).child(index - 1);
  if (previous.type.name !== "blockMath") return null;
  return { pos: at.before(), opens: at.parent.attrs.opens === true };
}

function setOpens(editor: Editor, opens: boolean): boolean {
  const found = continuation(editor.state);
  if (!found || found.opens === opens) return false;
  const tr = closeHistory(editor.state.tr);
  const node = tr.doc.nodeAt(found.pos);
  if (!node || node.type.name !== "paragraph") return false;
  tr.setNodeMarkup(found.pos, undefined, { ...node.attrs, opens });
  editor.view.dispatch(tr);
  return true;
}

function selectFormula(editor: Editor): boolean {
  const found = continuation(editor.state);
  if (!found || found.opens) return false;
  const before = editor.state.doc.resolve(found.pos).nodeBefore;
  if (!before || before.type.name !== "blockMath") return false;
  const at = found.pos - before.nodeSize;
  const tr = editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at));
  editor.view.dispatch(tr);
  return true;
}

/* ArrowDown on a selected block formula moves downward and adds nothing.
   When the formula ends its container, the selection moves onto the block that
   follows the container. When nothing follows, the selection stays on the formula.
   Command-Return in the open field is what adds the continuation. */
function selectBelow(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== "blockMath") return false;
  const next = Selection.findFrom(editor.state.doc.resolve(selection.to), 1);
  if (next) editor.view.dispatch(editor.state.tr.setSelection(next).scrollIntoView());
  return true;
}

/* Enter and Backspace run before the keymap that splits a block and joins backward.
   The dispatch is direct: commands.command dispatches even when a command returns
   false, and that would take Enter from the keymap. Backspace on a continuation
   selects the formula, so joinBackward does not delete that atom. ProseMirror
   does not call a keymap while an input method is composing. */
export const ParagraphOpens = Extension.create({
  name: "paragraphOpens",
  priority: 1100,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          opens: {
            default: false,
            parseHTML: (element) => element.getAttribute("data-opens") === "true",
            renderHTML: (attributes) => (attributes.opens ? { "data-opens": "true" } : {}),
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const found = continuation(this.editor.state);
        if (!found || found.opens) return false;
        return setOpens(this.editor, true);
      },
      Backspace: () => {
        const found = continuation(this.editor.state);
        if (!found) return false;
        if (found.opens) return setOpens(this.editor, false);
        return selectFormula(this.editor);
      },
      ArrowDown: () => selectBelow(this.editor),
    };
  },
});
