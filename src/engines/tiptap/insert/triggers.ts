/**
 * The backslash and the at sign that open a menu.
 * The mark is the character just before the caret, anywhere in a text block,
 * and the range is that character alone. The text after the caret stays.
 * An inline atom occupies a position and adds nothing to the block's text,
 * so that character is one before the caret, not an index into the block's text.
 * Only a typed mark opens a menu. A caret moved after a mark already in the
 * text, a paste, a drop, and an undo leave the menu closed.
 */

import { isHistoryTransaction } from "@tiptap/pm/history";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { inlineFieldAt } from "../inline/index.ts";

function markBeforeCaret(state: EditorState, mark: string): { from: number; to: number; text: string } | null {
  if (!state.selection.empty) return null;
  const at = state.selection.$from;
  if (!at.parent.isTextblock) return null;
  if (inCode(state)) return null;
  const before = at.nodeBefore;
  if (!before?.isText) return null;
  const text = before.text;
  if (text === undefined || !text.endsWith(mark)) return null;
  return { from: at.pos - 1, to: at.pos, text };
}

/** Whether `tr` is typing, the only change that may open a menu. */
export function typedChange(tr: Transaction): boolean {
  return tr.docChanged && tr.getMeta("uiEvent") === undefined && !isHistoryTransaction(tr);
}

export function slashRange(state: EditorState): { from: number; to: number } | null {
  const found = markBeforeCaret(state, "\\");
  if (!found) return null;
  return { from: found.from, to: found.to };
}

export function atRange(state: EditorState): { from: number; to: number } | null {
  const field = inlineFieldAt(state.selection.$from);
  if (field !== null && !field.mention) return null;
  const found = markBeforeCaret(state, "@");
  if (!found) return null;
  const text = found.text;
  if (text.length > 1) {
    if (text[text.length - 2] !== " ") return null;
    return { from: found.from, to: found.to };
  }
  const earlier = state.doc.resolve(found.from).nodeBefore;
  if (earlier && !(earlier.isText && earlier.text?.endsWith(" "))) return null;
  return { from: found.from, to: found.to };
}

function inCode(state: EditorState): boolean {
  const at = state.selection.$from;
  if (at.parent.type.spec.code) return true;
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.spec.code) return true;
  }
  return at.marks().some((mark) => mark.type.name === "code");
}
