/**
 * Comments stored on a block.
 * The attribute is a list of strings. An empty list is the default and is not stored.
 * The chord adds a comment on the innermost block that draws a bar.
 */

import { Extension, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, type Selection } from "@tiptap/pm/state";
import { blockBarChain } from "../block/chain.ts";

/** The blocks that draw a bar, and so may carry a comment. */
export const commentTypes = [
  "statement",
  "environment",
  "paragraph",
  "heading",
  "blockMath",
  "figure",
  "bulletList",
  "orderedList",
  "taskList",
  "listItem",
  "taskItem",
  "table",
  "codeBlock",
  "blockquote",
  "horizontalRule",
] as const;

function commentStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const list: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string") list.push(entry);
  }
  return list;
}

function commentsFrom(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    return commentStrings(JSON.parse(raw));
  } catch {
    return [];
  }
}

export const BlockComment = Extension.create({
  name: "blockComment",

  addGlobalAttributes() {
    return [
      {
        types: [...commentTypes],
        attributes: {
          comments: {
            default: [],
            parseHTML: (element) => commentsFrom(element.getAttribute("data-comments")),
            renderHTML: (attributes) => {
              const comments = commentStrings(attributes.comments);
              if (comments.length === 0) return {};
              return { "data-comments": JSON.stringify(comments) };
            },
          },
        },
      },
    ];
  },
});

/** The comments on a block. Entries that are not strings are dropped. */
export function commentsOf(node: ProseNode | null | undefined): string[] {
  if (!node) return [];
  return commentStrings(node.attrs.comments);
}

/**
 * The block Alt-Command-M comments.
 * A node selection comments that block when it draws a bar, and otherwise the
 * innermost bar that holds it. A caret in a name comments the statement,
 * and a caret in a head comments the environment, because neither draws a bar.
 */
export function commentTarget(doc: ProseNode, selection: Selection): number | null {
  const parentName = selection.$from.parent.type.name;
  if (!(selection instanceof NodeSelection) && (parentName === "statementName" || parentName === "environmentHead")) {
    const depth = selection.$from.depth;
    if (depth < 1) return null;
    return selection.$from.before(depth - 1);
  }
  const chain = blockBarChain(doc, selection instanceof NodeSelection ? selection.from : selection.head);
  if (chain.length === 0) return null;
  if (selection instanceof NodeSelection) {
    const own = chain.find((bar) => bar.pos === selection.from);
    if (own) return own.pos;
  }
  return chain[chain.length - 1]?.pos ?? null;
}

/**
 * Writes one comment of the block at `pos`.
 * An index equal to the length appends the trimmed text, and a blank append
 * does nothing. An index inside the list replaces that entry, or removes it
 * when the trimmed text is empty. Any other index does nothing.
 * The history group is closed first, so the write is its own undo step.
 * An unchanged value dispatches nothing.
 */
export function writeComment(editor: Editor, pos: number, index: number, value: string): boolean {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || !Object.prototype.hasOwnProperty.call(node.attrs, "comments")) return false;
  const next = value.trim();
  const list = commentsOf(node);
  let nextList: string[];
  if (index === list.length) {
    if (next === "") return false;
    nextList = [...list, next];
  } else if (index >= 0 && index < list.length) {
    if (next === "") nextList = [...list.slice(0, index), ...list.slice(index + 1)];
    else if (next === list[index]) return false;
    else nextList = list.map((entry, entryIndex) => (entryIndex === index ? next : entry));
  } else return false;
  const tr = closeHistory(editor.state.tr);
  tr.setNodeMarkup(pos, undefined, { ...node.attrs, comments: nextList });
  editor.view.dispatch(tr);
  return true;
}

export type CommentMode = "chosen" | "source";

export type NoteKind = "comment" | "footnote";

type OpenNote = (kind: NoteKind, pos: number, index: number, mode: CommentMode) => void;

let openNote: OpenNote | null = null;

export function bindCommentOpen(next: OpenNote | null) {
  openNote = next;
}

/** Asks the window to open the comment at `index`. */
export function requestComment(pos: number, index: number, mode: CommentMode) {
  openNote?.("comment", pos, index, mode);
}

/** Asks the window to open the footnote at `pos`. Nothing is stored until it is written. */
export function requestFootnote(pos: number, mode: CommentMode) {
  openNote?.("footnote", pos, 0, mode);
}

/**
 * Opens a new comment on the block at `pos`, in the source.
 * Nothing is stored until that comment is written with text.
 */
export function addComment(editor: Editor, pos: number): boolean {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || !Object.prototype.hasOwnProperty.call(node.attrs, "comments")) return false;
  requestComment(pos, commentsOf(node).length, "source");
  return true;
}

type CommentSession = {
  commit: () => void;
  abandon: () => void;
};

let commentSession: CommentSession | null = null;

/** The open source field. The window flushes it before a write, as it flushes a formula. */
export function bindCommentSession(next: CommentSession | null) {
  commentSession = next;
}

export function commitCommentSession() {
  commentSession?.commit();
}

export function abandonCommentSession() {
  commentSession?.abandon();
}
