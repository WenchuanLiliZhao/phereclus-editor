/**
 * The table of places that hold only inline content.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "../schema/index.ts";
import { deckField, inlineFieldAt } from "./index.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content });
}

function at(editor: Editor, type: string): ResolvedPos {
  let pos: number | null = null;
  editor.state.doc.descendants((node, nodePos) => {
    if (pos !== null) return false;
    if (node.type.name !== type) return true;
    pos = nodePos + 1;
    return false;
  });
  if (pos === null) throw new Error(`No ${type}.`);
  return editor.state.doc.resolve(pos);
}

describe("inline fields", () => {
  test("a paragraph takes blocks, and a head, a caption, and the deck do not", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Plain" }] },
        {
          type: "statement",
          content: [{ type: "statementName", content: [{ type: "text", text: "Name" }] }, { type: "paragraph" }],
        },
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [{ type: "environmentHead", content: [{ type: "text", text: "Head" }] }, { type: "paragraph" }],
        },
        { type: "figure", content: [{ type: "figcaption", content: [{ type: "text", text: "Caption" }] }] },
      ],
    });
    expect(inlineFieldAt(at(editor, "paragraph"))).toBeNull();
    expect(inlineFieldAt(at(editor, "statementName"))).toEqual({
      name: "statementName",
      reference: false,
      mention: false,
    });
    expect(inlineFieldAt(at(editor, "environmentHead"))).toEqual({
      name: "environmentHead",
      reference: false,
      mention: false,
    });
    expect(inlineFieldAt(at(editor, "figcaption"))).toEqual({
      name: "figcaption",
      reference: true,
      mention: true,
    });
    expect(deckField).toEqual({ name: "deck", reference: true, mention: true });
    editor.destroy();
  });
});
