/**
 * The title of a statement and of an environment is not typed in the text.
 * The menu writes it. A selection that lands in the title moves on: into the
 * body, or, when it came from that body, to the block before the container.
 * A body that holds text takes a caret at its start. An atom is selected as a node.
 * Backspace at the start of the first body block does not join the title.
 */

import type { Node as ProseNode } from "@tiptap/pm/model";
import type { EditorState, Selection, Transaction } from "@tiptap/pm/state";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const TITLES = new Set(["statementName", "environmentHead"]);

function inTitle(state: EditorState): boolean {
  return TITLES.has(state.selection.$from.parent.type.name);
}

/**
 * Whether the selection left the start of the first block of the body, which shares its line with the title.
 * A caret one character into that block is not leaving. The browser may move it into the title, and it belongs at the start.
 * A selection that came from a later block, as ArrowUp from the second paragraph does, is not leaving.
 */
function cameFromBody(oldState: EditorState, containerPos: number): boolean {
  const at = oldState.selection.$from;
  if (at.depth < 2 || TITLES.has(at.parent.type.name)) return false;
  for (let depth = at.depth - 1; depth >= 1; depth -= 1) {
    if (at.before(depth) === containerPos) return at.index(depth) === 1 && at.parentOffset === 0;
  }
  return false;
}

/**
 * The selection that stands in the first body block.
 * A text block, and a block that contains one, take a caret at the start of that text.
 * An atom, which has no such place, is selected as a node.
 */
export function selectionInBody(doc: ProseNode, bodyPos: number, body: ProseNode): Selection {
  if (body.isTextblock) return TextSelection.create(doc, bodyPos + 1);
  const end = bodyPos + body.nodeSize;
  const near = TextSelection.near(doc.resolve(Math.min(bodyPos + 1, doc.content.size)), 1);
  if (near.from > bodyPos && near.to < end) return near;
  return NodeSelection.create(doc, bodyPos);
}

function moveToBody(state: EditorState, containerPos: number): Transaction | null {
  const container = state.doc.nodeAt(containerPos);
  if (!container || container.childCount < 2) return null;
  const head = container.child(0);
  const body = container.child(1);
  const bodyPos = containerPos + 1 + head.nodeSize;
  const next = selectionInBody(state.doc, bodyPos, body);
  if (next.eq(state.selection)) return null;
  return state.tr.setSelection(next);
}

function moveOut(state: EditorState, fromBody: boolean, containerPos: number): Transaction | null {
  if (fromBody) {
    const near = TextSelection.near(state.doc.resolve(containerPos), -1);
    if (!TITLES.has(near.$from.parent.type.name) && !near.eq(state.selection)) return state.tr.setSelection(near);
  }
  return moveToBody(state, containerPos);
}

/** Backspace here would join the title into the body. */
function atStartOfFirstBody(state: EditorState): boolean {
  const selection = state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty || selection.$from.parentOffset !== 0) return false;
  const at = selection.$from;
  if (!at.parent.isTextblock) return false;
  for (let depth = at.depth - 1; depth >= 1; depth -= 1) {
    const node = at.node(depth);
    if (node.type.name !== "statement" && node.type.name !== "environment") continue;
    if (at.index(depth) !== 1 || node.childCount < 2) return false;
    const bodyStart = at.start(depth) + node.child(0).nodeSize;
    return at.before(at.depth) === bodyStart;
  }
  return false;
}

function leaveTitle(view: EditorView): void {
  const at = view.state.selection.$from;
  if (!TITLES.has(at.parent.type.name) || at.depth < 2) return;
  const tr = moveOut(view.state, false, at.before(-1));
  if (tr) view.dispatch(tr);
}

/** Keeps the caret and the keyboard out of a title. */
export function titleGuard(): Plugin {
  return new Plugin({
    props: {
      handleTextInput(view, from, _to, text) {
        if (!TITLES.has(view.state.doc.resolve(from).parent.type.name)) return false;
        // The start of the body stands on the line of the title, and the browser may write a key typed there into the title.
        const selection = view.state.selection;
        if (!inTitle(view.state)) view.dispatch(view.state.tr.insertText(text, selection.from, selection.to));
        return true;
      },
      handlePaste(view) {
        if (!inTitle(view.state)) return false;
        leaveTitle(view);
        return true;
      },
      handleDrop(view) {
        if (!inTitle(view.state)) return false;
        leaveTitle(view);
        return true;
      },
      handleKeyDown(view, event) {
        if (inTitle(view.state)) {
          leaveTitle(view);
          return true;
        }
        return event.key === "Backspace" && atStartOfFirstBody(view.state);
      },
    },
    appendTransaction(_transactions, oldState, state) {
      const at = state.selection.$from;
      if (!TITLES.has(at.parent.type.name) || at.depth < 2) return null;
      return moveOut(state, cameFromBody(oldState, at.before(-1)), at.before(-1));
    },
  });
}
