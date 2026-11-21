/**
 * Insertion of a circle from the slash menu's range.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "./extensions.ts";
import { insertFigure } from "./figure.ts";
import { slashRange } from "./math.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content });
  return { editor, element };
}

describe("insert a figure", () => {
  test("a slash becomes a selected circle", () => {
    const { editor, element } = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "/" }] }],
    });
    editor.commands.setTextSelection(2);
    const range = slashRange(editor.state);
    expect(range).not.toBeNull();
    const pos = insertFigure(editor, range ?? undefined);
    expect(pos).not.toBeNull();
    const selection = editor.state.selection;
    expect(selection instanceof NodeSelection && selection.node.type.name).toBe("figure");
    expect(selection instanceof NodeSelection && selection.node.attrs.params).toEqual({ version: 1, turns: 0.125 });
    editor.destroy();
    element.remove();
  });
});
