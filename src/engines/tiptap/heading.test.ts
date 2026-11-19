/**
 * The one heading of the reading.
 * A hash at the start of a line becomes a subsection, and a deeper mark does not.
 */

import { Editor } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";

function editorWith() {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({
    element,
    extensions: tiptapExtensions(),
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
}

function typeAtStart(editor: Editor, text: string) {
  editor.commands.setTextSelection(1);
  const view = editor.view;
  const handled =
    view.someProp("handleTextInput", (handler) => handler(view, 1, 1, text, () => view.state.tr)) ?? false;
  if (!handled) view.dispatch(view.state.tr.insertText(text, 1, 1));
}

function heading(editor: Editor) {
  const node = editor.state.doc.firstChild;
  if (node?.type.name !== "heading") return null;
  return node.attrs.level;
}

describe("subsection", () => {
  test("one hash and two hashes become the subsection, and three stay text", () => {
    const one = editorWith();
    typeAtStart(one, "# ");
    expect(heading(one)).toBe(2);
    one.destroy();

    const two = editorWith();
    typeAtStart(two, "## ");
    expect(heading(two)).toBe(2);
    two.destroy();

    const three = editorWith();
    typeAtStart(three, "### ");
    expect(heading(three)).toBeNull();
    expect(three.state.doc.textContent).toBe("### ");
    three.destroy();
  });

  test("another level is refused", () => {
    const editor = editorWith();
    expect(editor.commands.setHeading({ level: 1 })).toBe(false);
    expect(editor.commands.setHeading({ level: 2 })).toBe(true);
    expect(heading(editor)).toBe(2);
    editor.destroy();
  });
});
