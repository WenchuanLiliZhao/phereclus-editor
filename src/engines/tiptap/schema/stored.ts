/**
 * The document handed to the host.
 * A paragraph stores `opens` only when it is true, and `continues` only when
 * it is true, so a body that never set either is not rewritten. A statement stores `aliases` only
 * when the list is not empty. A block stores `comments` only when the list
 * is not empty. A list stores a label, a face, or a continuation only when
 * one is set.
 */

import type { Editor, JSONContent } from "@tiptap/core";
import { figureForm, isFigureCellStop, widthToStore } from "../../../blocks/figure/width.ts";
import { aliasesOf } from "../../../blocks/statement/targets.ts";

function commentStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const list: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string") list.push(entry);
  }
  return list;
}

function storedNode(node: JSONContent): JSONContent {
  const next: JSONContent = { ...node };
  if (node.content) next.content = node.content.map(storedNode);
  if (!next.attrs) return next;
  const attrs = { ...next.attrs };
  if (next.type === "paragraph" && attrs.opens === false) delete attrs.opens;
  if (next.type === "paragraph" && attrs.continues === false) delete attrs.continues;
  if (next.type === "statement") {
    const aliases = aliasesOf(attrs.aliases);
    if (aliases.length === 0) delete attrs.aliases;
    else attrs.aliases = aliases;
  }
  if (Object.prototype.hasOwnProperty.call(attrs, "comments")) {
    const comments = commentStrings(attrs.comments);
    if (comments.length === 0) delete attrs.comments;
    else attrs.comments = comments;
  }
  if (next.type === "orderedList" || next.type === "bulletList" || next.type === "listItem") {
    if (attrs.label == null) delete attrs.label;
  }
  if (next.type === "orderedList") {
    if (attrs.font == null) delete attrs.font;
    if (attrs.resume !== true) delete attrs.resume;
  }
  if (next.type === "tableCell" || next.type === "tableHeader") {
    if (attrs.colspan === 1) delete attrs.colspan;
    if (attrs.rowspan === 1) delete attrs.rowspan;
    if (attrs.colwidth == null) delete attrs.colwidth;
    if (attrs.align == null) delete attrs.align;
  }
  if (next.type === "figure") {
    const form = figureForm(attrs.form);
    if (attrs.form === "builtin") delete attrs.form;
    if (attrs.src === "") delete attrs.src;
    if (attrs.kind === "circle" || attrs.kind === "") delete attrs.kind;
    const params = attrs.params;
    if (typeof params !== "object" || params === null || Array.isArray(params) || Object.keys(params).length === 0) {
      delete attrs.params;
    }
    if (!isFigureCellStop(attrs.width) || widthToStore(form, attrs.width) === null) delete attrs.width;
  }
  if (Object.keys(attrs).length === 0) delete next.attrs;
  else next.attrs = attrs;
  return next;
}

export function storedJSON(editor: Editor): JSONContent {
  return storedNode(editor.getJSON());
}
