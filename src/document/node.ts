/**
 * The JSON tree of a stored document, in the shape TipTap writes.
 * This file loads no editor, so the main process can read the shape.
 */

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: readonly DocNode[];
  marks?: readonly { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMark(value: unknown): boolean {
  if (!isRecord(value) || typeof value.type !== "string") return false;
  return value.attrs === undefined || isRecord(value.attrs);
}

/** Whether `value` has the shape of one node of a document. */
export function isDocNode(value: unknown): value is DocNode {
  if (!isRecord(value) || typeof value.type !== "string") return false;
  if (value.attrs !== undefined && !isRecord(value.attrs)) return false;
  if (value.text !== undefined && typeof value.text !== "string") return false;
  if (value.content !== undefined) {
    if (!Array.isArray(value.content) || !value.content.every(isDocNode)) return false;
  }
  if (value.marks !== undefined) {
    if (!Array.isArray(value.marks) || !value.marks.every(isMark)) return false;
  }
  return true;
}

/** A document of one empty paragraph. */
export function emptyDocument(): DocNode {
  return { type: "doc", content: [{ type: "paragraph" }] };
}
