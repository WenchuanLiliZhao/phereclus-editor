/**
 * The slash and the at sign that open a menu.
 * The mark is the last character of the text node before the caret.
 * An inline atom occupies a position and adds nothing to the block's text,
 * so that character is one before the caret, not an index into the block's text.
 */

import type { EditorState } from "@tiptap/pm/state";
import { inlineFieldAt } from "../inline/index.ts";

function markAtEnd(state: EditorState, mark: string): { from: number; to: number; text: string } | null {
  const at = state.selection.$from;
  if (!at.parent.isTextblock || at.parentOffset !== at.parent.content.size) return null;
  if (inCode(state)) return null;
  const before = at.nodeBefore;
  if (!before?.isText) return null;
  const text = before.text;
  if (text === undefined || !text.endsWith(mark)) return null;
  return { from: at.pos - 1, to: at.end(), text };
}

export function slashRange(state: EditorState): { from: number; to: number } | null {
  const found = markAtEnd(state, "/");
  if (!found) return null;
  return { from: found.from, to: found.to };
}

export function atRange(state: EditorState): { from: number; to: number } | null {
  if (!state.selection.empty) return null;
  const field = inlineFieldAt(state.selection.$from);
  if (field !== null && !field.mention) return null;
  const found = markAtEnd(state, "@");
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
