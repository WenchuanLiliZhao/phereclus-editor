/**
 * Checks a stored document against the editor schema. A failure is returned,
 * so a page that cannot be opened is not written back.
 */

import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import type { DocNode } from "./node.ts";
import { tiptapExtensions } from "../engines/tiptap/extensions.ts";

export function editorSchema() {
  return getSchema(tiptapExtensions());
}

export function checkDoc(doc: DocNode): Error | null {
  try {
    const node = Node.fromJSON(editorSchema(), doc);
    node.check();
  } catch (error) {
    return error instanceof Error ? error : new Error("Invalid document.");
  }
  if (hasNestedStatement(doc, "doc")) return new Error("A statement is nested.");
  return null;
}

function hasNestedStatement(node: DocNode, parentType: string): boolean {
  if (node.type === "statement" && parentType !== "doc") return true;
  return (node.content ?? []).some((child) => hasNestedStatement(child, node.type));
}
