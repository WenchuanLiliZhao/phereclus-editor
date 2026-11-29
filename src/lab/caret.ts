/**
 * The lab reads the caret of the live editor, places it, and measures a point
 * beside a line. A block is found by its text: the first text block, in the
 * order of the document, whose text is exactly the given string.
 */

import type { Editor } from "@tiptap/core";
import { caretReport, type CaretReport } from "../engines/tiptap/index.ts";

export type LabCaret = CaretReport & {
  focused: boolean;
  /** Whether the caret the browser draws stands where the editor's head stands. Null when there is no caret to compare. */
  domAgrees: boolean | null;
};

export type CaretAt = "start" | "end" | number;

function liveEditor(): Editor {
  const dom = document.querySelector("[data-testid='tiptap-editor'] .ProseMirror") as (HTMLElement & { editor?: Editor }) | null;
  if (!dom?.editor) throw new Error("The lab editor is not mounted.");
  return dom.editor;
}

/** A title takes no caret, so a block is never found in one. */
const TITLES = new Set(["statementName", "environmentHead"]);

function blockByText(editor: Editor, text: string): { pos: number; size: number } {
  let found: { pos: number; size: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.isTextblock && !TITLES.has(node.type.name) && node.textContent === text) {
      found = { pos, size: node.content.size };
      return false;
    }
    return true;
  });
  if (!found) throw new Error(`No text block reads "${text}".`);
  return found;
}

function inside(block: { pos: number; size: number }, at: CaretAt): number {
  const offset = at === "start" ? 0 : at === "end" ? block.size : at;
  return block.pos + 1 + offset;
}

export function labCaret(): LabCaret {
  const editor = liveEditor();
  const view = editor.view;
  const report = caretReport(editor.state);
  let domAgrees: boolean | null = null;
  const dom = document.getSelection();
  if (report.kind === "text" && report.empty && dom?.focusNode && view.dom.contains(dom.focusNode)) {
    try {
      domAgrees = view.posAtDOM(dom.focusNode, dom.focusOffset) === editor.state.selection.head;
    } catch {
      domAgrees = false;
    }
  }
  return { ...report, focused: view.hasFocus(), domAgrees };
}

/** Focuses at once. The focus command of the editor waits a frame, and a key pressed before then goes to the page. */
export function placeCaret(text: string, at: CaretAt) {
  const editor = liveEditor();
  editor.view.focus();
  editor.commands.setTextSelection(inside(blockByText(editor, text), at));
}

/** A point on the middle of the last line of the block, `dx` pixels to the right of its last character. */
export function pointAfter(text: string, dx: number): { x: number; y: number } {
  const editor = liveEditor();
  const end = inside(blockByText(editor, text), "end");
  const rect = editor.view.coordsAtPos(end, -1);
  return { x: rect.right + dx, y: (rect.top + rect.bottom) / 2 };
}
