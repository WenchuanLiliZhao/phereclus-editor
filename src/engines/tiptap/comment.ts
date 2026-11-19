/**
 * A comment stored on a block.
 * The attribute is a string. An empty string is the default and is not stored.
 * The chord comments the innermost block that draws a bar.
 */

import { Extension, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, type Selection } from "@tiptap/pm/state";
import { blockBarChain } from "./block-bars.ts";

/** The blocks that draw a bar, and so may carry a comment. */
export const commentTypes = [
  "statement",
  "paragraph",
  "heading",
  "blockMath",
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

export const BlockComment = Extension.create({
  name: "blockComment",

  addGlobalAttributes() {
    return [
      {
        types: [...commentTypes],
        attributes: {
          comment: {
            default: "",
            parseHTML: (element) => element.getAttribute("data-comment") ?? "",
            renderHTML: (attributes) => {
              const comment = attributes.comment;
              if (typeof comment !== "string" || comment === "") return {};
              return { "data-comment": comment };
            },
          },
        },
      },
    ];
  },
});

export function commentOf(node: ProseNode | null | undefined): string {
  if (!node) return "";
  const value = node.attrs.comment;
  return typeof value === "string" ? value : "";
}

/**
 * The block Alt-Command-M comments.
 * A node selection comments that block when it draws a bar, and otherwise the
 * innermost bar that holds it. A caret in a name comments the statement,
 * because the name draws no bar.
 */
export function commentTarget(doc: ProseNode, selection: Selection): number | null {
  if (!(selection instanceof NodeSelection) && selection.$from.parent.type.name === "statementName") {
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
 * Writes the comment back when it differs.
 * Space at either end is dropped. An empty result clears the attribute.
 * The history group is closed first, so the write is its own undo step.
 * An unchanged value dispatches nothing.
 */
export function writeComment(editor: Editor, pos: number, value: string): boolean {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || !Object.prototype.hasOwnProperty.call(node.attrs, "comment")) return false;
  const next = value.trim();
  if (commentOf(node) === next) return false;
  const tr = closeHistory(editor.state.tr);
  tr.setNodeMarkup(pos, undefined, { ...node.attrs, comment: next });
  editor.view.dispatch(tr);
  return true;
}

export type CommentMode = "reading" | "source";

type OpenComment = (pos: number, mode: CommentMode) => void;

let openComment: OpenComment | null = null;

export function bindCommentOpen(next: OpenComment | null) {
  openComment = next;
}

export function requestComment(pos: number, mode: CommentMode) {
  openComment?.(pos, mode);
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
