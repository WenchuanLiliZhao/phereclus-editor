/**
 * The deck is one paragraph.
 * Plain text is stored as a string. A mark or an inline node is stored as the paragraph.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../../document/node.ts";
import { deckDocument, deckExtensions, deckHasText, storedDeck } from "./index.ts";

function mount(content: DocNode) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: deckExtensions(), content: content as JSONContent });
}

describe("deck", () => {
  test("stores plain text as a string and a mark or an inline node as a paragraph", () => {
    const empty = mount(deckDocument(""));
    expect(storedDeck(empty.getJSON() as DocNode)).toBe("");
    expect(empty.view.dom.querySelector("p")?.hasAttribute("data-deck-placeholder")).toBe(true);
    empty.destroy();

    const plain = mount(deckDocument("A line"));
    expect(storedDeck(plain.getJSON() as DocNode)).toBe("A line");
    expect(plain.view.dom.querySelector("[data-deck-placeholder]")).toBeNull();
    plain.destroy();

    const marked = mount(
      deckDocument({
        type: "paragraph",
        content: [{ type: "text", text: "A line", marks: [{ type: "bold" }] }],
      }),
    );
    expect(storedDeck(marked.getJSON() as DocNode)).toEqual({
      type: "paragraph",
      content: [{ type: "text", text: "A line", marks: [{ type: "bold" }] }],
    });
    marked.destroy();

    const math = mount(
      deckDocument({
        type: "paragraph",
        content: [{ type: "inlineMath", attrs: { latex: "x" } }],
      }),
    );
    const stored = storedDeck(math.getJSON() as DocNode);
    expect(typeof stored).not.toBe("string");
    if (typeof stored !== "string") {
      expect(stored.type).toBe("paragraph");
      expect(stored.content?.[0]?.type).toBe("inlineMath");
    }
    math.destroy();
  });

  test("holds one paragraph, and Enter does not split it", () => {
    const editor = mount(deckDocument(""));
    expect(editor.schema.nodes.heading).toBeUndefined();
    expect(editor.schema.nodes.blockMath).toBeUndefined();
    expect(editor.schema.nodes.inlineMath).toBeDefined();
    expect(editor.schema.topNodeType.spec.content).toBe("paragraph");
    const paragraphType = editor.schema.nodes.paragraph;
    if (paragraphType === undefined) throw new Error("The deck has no paragraph.");
    const one = paragraphType.create();
    expect(editor.schema.topNodeType.validContent(Fragment.from([one, one]))).toBe(false);
    editor.commands.insertContent("Hello");
    expect(editor.commands.keyboardShortcut("Enter")).toBe(true);
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.textContent).toBe("Hello");
    expect(editor.commands.keyboardShortcut("Shift-Enter")).toBe(true);
    expect(editor.state.doc.firstChild?.textContent).toBe("Hello");
    const paragraph = editor.state.doc.firstChild;
    let broken = false;
    if (paragraph) {
      for (let index = 0; index < paragraph.childCount; index += 1) {
        if (paragraph.child(index).type.name === "hardBreak") broken = true;
      }
    }
    expect(broken).toBe(true);
    editor.destroy();
  });

  test("an empty string is hidden, and a mark on blank text is not", () => {
    expect(deckHasText("")).toBe(false);
    expect(deckHasText("  ")).toBe(false);
    expect(deckHasText("A line")).toBe(true);
    expect(deckHasText({ type: "paragraph" })).toBe(false);
    expect(
      deckHasText({
        type: "paragraph",
        content: [{ type: "text", text: "  ", marks: [{ type: "italic" }] }],
      }),
    ).toBe(true);
  });
});
