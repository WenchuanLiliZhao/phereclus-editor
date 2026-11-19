/**
 * Keys of a statement.
 * Enter in the name moves into the body. Enter on the last empty paragraph
 * leaves the statement. Backspace at the start of the first body block returns
 * to the name. These run after the formula continuation and before the default
 * keymap, so a continuation takes the first Enter and leaving takes the next.
 */

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { GapCursor } from "@tiptap/pm/gapcursor";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import type { Selection } from "@tiptap/pm/state";

function onEdgeLine(editor: Editor, at: TextSelection["$from"], direction: -1 | 1): boolean {
  const view = editor.view;
  const dom = view.nodeDOM(at.before());
  if (!(dom instanceof HTMLElement)) return true;
  const box = dom.getBoundingClientRect();
  const coords = view.coordsAtPos(at.pos);
  const line = Math.max(coords.bottom - coords.top, 1);
  if (direction < 0) return coords.top <= box.top + line / 2;
  return coords.bottom >= box.bottom - line / 2;
}

/** ArrowUp on the first line of the name moves into the block above the statement. */
function arrowAboveName(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "statementName" || at.depth < 1) return false;
  if (!onEdgeLine(editor, at, -1)) return false;
  const statement = at.node(-1);
  if (statement.type.name !== "statement") return false;
  const statementPos = at.before(-1);
  const before = editor.state.doc.resolve(statementPos).nodeBefore;
  if (!before) return true;
  const tr = editor.state.tr;
  const next = before.isTextblock
    ? tr.setSelection(TextSelection.near(tr.doc.resolve(statementPos - 1), -1))
    : tr.setSelection(NodeSelection.create(tr.doc, statementPos - before.nodeSize));
  editor.view.dispatch(next);
  return true;
}

function enterName(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection)) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "statementName" || at.depth < 1) return false;
  const statement = at.node(-1);
  if (statement.type.name !== "statement" || statement.childCount < 2) return false;
  const body = statement.child(1);
  const bodyPos = at.before(-1) + 1 + statement.child(0).nodeSize;
  const tr = editor.state.tr;
  const next = body.isTextblock
    ? tr.setSelection(TextSelection.create(tr.doc, bodyPos + 1))
    : tr.setSelection(NodeSelection.create(tr.doc, bodyPos));
  editor.view.dispatch(next);
  return true;
}

function leaveStatement(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return false;
  const statement = at.node(-1);
  if (statement.type.name !== "statement") return false;
  if (at.index(-1) !== statement.childCount - 1) return false;

  const onlyBody = statement.childCount === 2;
  const statementPos = at.before(-1);
  const afterStatement = statementPos + statement.nodeSize;
  let tr = editor.state.tr;
  if (!onlyBody) tr = tr.delete(at.before(), at.after());

  const mappedAfter = tr.mapping.map(afterStatement);
  const next = tr.doc.nodeAt(mappedAfter);
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  if (next?.type.name === "paragraph" && next.content.size === 0) {
    tr = tr.setSelection(TextSelection.create(tr.doc, mappedAfter + 1));
  } else {
    tr = tr.insert(mappedAfter, paragraph.create());
    tr = tr.setSelection(TextSelection.create(tr.doc, mappedAfter + 1));
  }
  editor.view.dispatch(tr);
  return true;
}

/** An empty paragraph that is not the last block stays inside, so Enter does not split the statement. */
function splitEmptyBody(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return false;
  const statement = at.node(-1);
  if (statement.type.name !== "statement") return false;
  if (at.index(-1) === statement.childCount - 1) return false;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const after = at.after();
  let tr = editor.state.tr.insert(after, paragraph.create());
  tr = tr.setSelection(TextSelection.create(tr.doc, after + 1));
  editor.view.dispatch(tr);
  return true;
}

function backspaceToName(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parentOffset !== 0 || !at.parent.isTextblock || at.depth < 2) return false;
  const statement = at.node(-1);
  if (statement.type.name !== "statement" || at.index(-1) !== 1) return false;
  const name = statement.child(0);
  if (name.type.name !== "statementName") return false;
  const end = at.before(-1) + 1 + name.nodeSize - 1;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, end)));
  return true;
}

/** The position of the name's text, when `selection` is the gap over a statement. */
function nameFromGap(selection: Selection): number | null {
  if (!(selection instanceof GapCursor)) return null;
  const at = selection.$from;
  const next = at.nodeAfter;
  if (next?.type.name === "statement" && next.firstChild?.type.name === "statementName") return at.pos + 2;
  if (at.parent.type.name === "statement" && at.index() === 0 && at.parent.firstChild?.type.name === "statementName") {
    return at.pos + 1;
  }
  return null;
}

/**
 * ArrowDown on the last line above a statement enters the name.
 * The same condition the gap cursor uses, so the two do not disagree.
 */
function arrowIntoStatement(editor: Editor): boolean {
  const selection = editor.state.selection;
  const doc = editor.state.doc;
  let statementPos = -1;
  if (selection instanceof TextSelection && selection.empty && selection.$from.parent.isTextblock) {
    if (!editor.view.endOfTextblock("down")) return false;
    statementPos = selection.$from.after();
  } else if (selection instanceof NodeSelection) {
    statementPos = selection.to;
  } else {
    return false;
  }
  const next = doc.nodeAt(statementPos);
  if (next?.type.name !== "statement" || next.firstChild?.type.name !== "statementName") return false;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, statementPos + 2)));
  return true;
}

function arrowBelowName(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "statementName") return false;
  if (!onEdgeLine(editor, at, 1)) return false;
  return enterName(editor);
}

export const statementKeys = Extension.create({
  name: "statementKeys",
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Enter: () => enterName(this.editor) || leaveStatement(this.editor) || splitEmptyBody(this.editor),
      Backspace: () => backspaceToName(this.editor),
      ArrowUp: () => arrowAboveName(this.editor),
      ArrowDown: () => arrowBelowName(this.editor) || arrowIntoStatement(this.editor),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(_transactions, _old, state) {
          const pos = nameFromGap(state.selection);
          if (pos === null) return null;
          return state.tr.setSelection(TextSelection.create(state.doc, pos));
        },
      }),
    ];
  },
});
