/**
 * The document handed to the host.
 * A paragraph stores `opens` only when it is true, so a body that never
 * opened a paragraph is not rewritten.
 */

import type { Editor, JSONContent } from "@tiptap/core";

function withoutClosedParagraph(node: JSONContent): JSONContent {
  const next: JSONContent = { ...node };
  if (node.content) next.content = node.content.map(withoutClosedParagraph);
  if (node.type !== "paragraph" || !node.attrs || node.attrs.opens !== false) return next;
  const attrs = { ...node.attrs };
  delete attrs.opens;
  if (Object.keys(attrs).length === 0) delete next.attrs;
  else next.attrs = attrs;
  return next;
}

export function storedJSON(editor: Editor): JSONContent {
  return withoutClosedParagraph(editor.getJSON());
}
