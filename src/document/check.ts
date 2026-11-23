/**
 * Checks a stored document against the editor schema. A failure is returned,
 * so a page that cannot be opened is not written back.
 */

import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import type { DocNode } from "./node.ts";
import { tiptapExtensions } from "../engines/tiptap/schema/index.ts";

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
  if (hasNested(doc, "doc", "statement")) return new Error("A statement is nested.");
  if (hasNested(doc, "doc", "environment")) return new Error("An environment is nested.");
  return null;
}

function hasNested(node: DocNode, parentType: string, type: string): boolean {
  if (node.type === type && parentType !== "doc") return true;
  return (node.content ?? []).some((child) => hasNested(child, node.type, type));
}
