/**
 * The paragraph that continues a block formula.
 * Enter opens it, Backspace closes it or selects the formula, and ArrowDown
 * makes the line when the formula ends its container.
 */

import { Extension, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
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

/* A selected block formula that ends its container has no line below it inside
   that container. ArrowDown makes that line, a continuation, as the page keeps a
   paragraph after a block that ends it. Where a block follows, the key is left
   to the default motion. */
function continueBelow(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== "blockMath") return false;
  const $end = editor.state.doc.resolve(selection.to);
  if ($end.nodeAfter) return false;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const index = $end.index();
  if (!$end.parent.canReplaceWith(index, index, paragraph)) return false;
  let tr = editor.state.tr.insert(selection.to, paragraph.create({ opens: false }));
  tr = tr.setSelection(TextSelection.create(tr.doc, selection.to + 1));
  editor.view.dispatch(tr.scrollIntoView());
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
      ArrowDown: () => continueBelow(this.editor),
    };
  },
});
