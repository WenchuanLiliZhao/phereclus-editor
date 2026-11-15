/**
 * The document file of one node.
 * The shape of the tree is defined in the document module.
 * The editor's schema is a later check, and this file does not load it.
 */

import { BODY_VERSION, type BodyFile } from "../contract.ts";
import { emptyDocument, isDocNode } from "../../src/document/node.ts";

function invalid(): never {
  throw new Error("Invalid body.");
}

function unsupported(): never {
  throw new Error("Unsupported body version.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A new document: one empty paragraph. */
export function newBody(): BodyFile {
  return { version: BODY_VERSION, doc: emptyDocument() };
}

/**
 * Read a document value.
 * A known version that this editor does not write is `Unsupported body version.`
 * Every other failure is `Invalid body.`
 */
export function readBodyValue(value: unknown): BodyFile {
  if (!isRecord(value)) invalid();
  const version = value.version;
  if (version !== BODY_VERSION) {
    if (typeof version === "number") unsupported();
    invalid();
  }
  if (!isDocNode(value.doc) || value.doc.type !== "doc") invalid();
  return { version: BODY_VERSION, doc: value.doc };
}

/** Read the text of a document file. */
export function parseBodyFile(text: string): BodyFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    invalid();
  }
  return readBodyValue(parsed);
}

/** The text of a document file, with a trailing newline. */
export function formatBody(body: BodyFile): string {
  return JSON.stringify({ version: body.version, doc: body.doc }, null, 2) + "\n";
}
