/**
 * Keys of an environment.
 * Enter in the head moves into the body. Enter on the last empty paragraph
 * leaves the environment. Backspace at the start of the first body block
 * returns to the head. These run after the formula continuation and before
 * the default keymap, so a continuation takes the first Enter and leaving
 * takes the next.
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

/** ArrowUp on the first line of the head moves into the block above the environment. */
function arrowAboveHead(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "environmentHead" || at.depth < 1) return false;
  if (!onEdgeLine(editor, at, -1)) return false;
  const environment = at.node(-1);
  if (environment.type.name !== "environment") return false;
  const environmentPos = at.before(-1);
  const before = editor.state.doc.resolve(environmentPos).nodeBefore;
  if (!before) return true;
  const tr = editor.state.tr;
  const next = before.isTextblock
    ? tr.setSelection(TextSelection.near(tr.doc.resolve(environmentPos - 1), -1))
    : tr.setSelection(NodeSelection.create(tr.doc, environmentPos - before.nodeSize));
  editor.view.dispatch(next);
  return true;
}

function enterHead(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection)) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "environmentHead" || at.depth < 1) return false;
  const environment = at.node(-1);
  if (environment.type.name !== "environment" || environment.childCount < 2) return false;
  const body = environment.child(1);
  const bodyPos = at.before(-1) + 1 + environment.child(0).nodeSize;
  const tr = editor.state.tr;
  const next = body.isTextblock
    ? tr.setSelection(TextSelection.create(tr.doc, bodyPos + 1))
    : tr.setSelection(NodeSelection.create(tr.doc, bodyPos));
  editor.view.dispatch(next);
  return true;
}

function leaveEnvironment(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return false;
  const environment = at.node(-1);
  if (environment.type.name !== "environment") return false;
  if (at.index(-1) !== environment.childCount - 1) return false;

  const onlyBody = environment.childCount === 2;
  const environmentPos = at.before(-1);
  const afterEnvironment = environmentPos + environment.nodeSize;
  let tr = editor.state.tr;
  if (!onlyBody) tr = tr.delete(at.before(), at.after());

  const mappedAfter = tr.mapping.map(afterEnvironment);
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

/** An empty paragraph that is not the last block stays inside, so Enter does not split the environment. */
function splitEmptyBody(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return false;
  const environment = at.node(-1);
  if (environment.type.name !== "environment") return false;
  if (at.index(-1) === environment.childCount - 1) return false;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const after = at.after();
  let tr = editor.state.tr.insert(after, paragraph.create());
  tr = tr.setSelection(TextSelection.create(tr.doc, after + 1));
  editor.view.dispatch(tr);
  return true;
}

function backspaceToHead(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parentOffset !== 0 || !at.parent.isTextblock || at.depth < 2) return false;
  const environment = at.node(-1);
  if (environment.type.name !== "environment" || at.index(-1) !== 1) return false;
  const head = environment.child(0);
  if (head.type.name !== "environmentHead") return false;
  const end = at.before(-1) + 1 + head.nodeSize - 1;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, end)));
  return true;
}

/** The position of the head's text, when `selection` is the gap over an environment. */
function headFromGap(selection: Selection): number | null {
  if (!(selection instanceof GapCursor)) return null;
  const at = selection.$from;
  const next = at.nodeAfter;
  if (next?.type.name === "environment" && next.firstChild?.type.name === "environmentHead") return at.pos + 2;
  if (at.parent.type.name === "environment" && at.index() === 0 && at.parent.firstChild?.type.name === "environmentHead") {
    return at.pos + 1;
  }
  return null;
}

/**
 * ArrowDown on the last line above an environment enters the head.
 * The same condition the gap cursor uses, so the two do not disagree.
 */
function arrowIntoEnvironment(editor: Editor): boolean {
  const selection = editor.state.selection;
  const doc = editor.state.doc;
  let environmentPos = -1;
  if (selection instanceof TextSelection && selection.empty && selection.$from.parent.isTextblock) {
    if (!editor.view.endOfTextblock("down")) return false;
    environmentPos = selection.$from.after();
  } else if (selection instanceof NodeSelection) {
    environmentPos = selection.to;
  } else {
    return false;
  }
  const next = doc.nodeAt(environmentPos);
  if (next?.type.name !== "environment" || next.firstChild?.type.name !== "environmentHead") return false;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, environmentPos + 2)));
  return true;
}

function arrowBelowHead(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "environmentHead") return false;
  if (!onEdgeLine(editor, at, 1)) return false;
  return enterHead(editor);
}

export const environmentKeys = Extension.create({
  name: "environmentKeys",
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Enter: () => enterHead(this.editor) || leaveEnvironment(this.editor) || splitEmptyBody(this.editor),
      Backspace: () => backspaceToHead(this.editor),
      ArrowUp: () => arrowAboveHead(this.editor),
      ArrowDown: () => arrowBelowHead(this.editor) || arrowIntoEnvironment(this.editor),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(_transactions, _old, state) {
          const pos = headFromGap(state.selection);
          if (pos === null) return null;
          return state.tr.setSelection(TextSelection.create(state.doc, pos));
        },
      }),
    ];
  },
});
