/**
 * The document handed to the host.
 * A paragraph stores `opens` only when it is true, so a body that never
 * opened a paragraph is not rewritten. A statement stores `aliases` only
 * when the list is not empty.
 */

import type { Editor, JSONContent } from "@tiptap/core";
import { aliasesOf } from "../../blocks/statement/targets.ts";

function storedNode(node: JSONContent): JSONContent {
  const next: JSONContent = { ...node };
  if (node.content) next.content = node.content.map(storedNode);
  if (next.type === "paragraph" && next.attrs?.opens === false) {
    const attrs = { ...next.attrs };
    delete attrs.opens;
    if (Object.keys(attrs).length === 0) delete next.attrs;
    else next.attrs = attrs;
  }
  if (next.type === "statement" && next.attrs) {
    const attrs = { ...next.attrs };
    const aliases = aliasesOf(attrs.aliases);
    if (aliases.length === 0) delete attrs.aliases;
    else attrs.aliases = aliases;
    if (Object.keys(attrs).length === 0) delete next.attrs;
    else next.attrs = attrs;
  }
  return next;
}

export function storedJSON(editor: Editor): JSONContent {
  return storedNode(editor.getJSON());
}
