/**
 * The document handed to the host.
 * A paragraph stores `opens` only when it is true, so a body that never
 * opened a paragraph is not rewritten. A statement stores `aliases` only
 * when the list is not empty. A block stores `comment` only when it is not
 * empty.
 */

import type { Editor, JSONContent } from "@tiptap/core";
import { aliasesOf } from "../../blocks/statement/targets.ts";

function storedNode(node: JSONContent): JSONContent {
  const next: JSONContent = { ...node };
  if (node.content) next.content = node.content.map(storedNode);
  if (!next.attrs) return next;
  const attrs = { ...next.attrs };
  if (next.type === "paragraph" && attrs.opens === false) delete attrs.opens;
  if (next.type === "statement") {
    const aliases = aliasesOf(attrs.aliases);
    if (aliases.length === 0) delete attrs.aliases;
    else attrs.aliases = aliases;
  }
  if (attrs.comment === "") delete attrs.comment;
  if (Object.keys(attrs).length === 0) delete next.attrs;
  else next.attrs = attrs;
  return next;
}

export function storedJSON(editor: Editor): JSONContent {
  return storedNode(editor.getJSON());
}
