/**
 * The shared placement of a block at the caret.
 * A formula opens the paragraph that follows a replaced line, and marks the
 * text after a split as a continuation. A statement does neither.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "../schema/index.ts";
import { selectedNode } from "./transaction.ts";
import { insertBlockquote } from "../quote/index.ts";
import { placeBlock } from "./place.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content });
}

function paragraph(text: string, opens?: boolean): JSONContent {
  const node: JSONContent = { type: "paragraph", content: [{ type: "text", text }] };
  if (opens !== undefined) node.attrs = { opens };
  return { type: "doc", content: [node] };
}

function blockMath(editor: Editor): ProseNode {
  return editor.schema.nodes.blockMath.create({ latex: "" });
}

function statement(editor: Editor): ProseNode {
  const name = editor.schema.nodes.statementName.create();
  const paragraph = editor.schema.nodes.paragraph.create();
  return editor.schema.nodes.statement.create({ kind: "theorem", id: "placedStatement00001" }, [name, paragraph]);
}

function apply(editor: Editor, node: ProseNode, opens: boolean) {
  const tr = placeBlock(editor.state, node, {
    insertAfter: (selection) => (opens ? selection instanceof NodeSelection : !(selection instanceof TextSelection)),
    opens,
    land: selectedNode,
  });
  if (!tr) throw new Error("The block was refused.");
  editor.view.dispatch(tr);
}

describe("placeBlock", () => {
  test("a split around a formula marks the following text as a continuation", () => {
    const editor = editorWith(paragraph("ab"));
    editor.commands.setTextSelection(2);
    apply(editor, blockMath(editor), true);
    expect(editor.getJSON()).toMatchObject({
      content: [
        { type: "paragraph", content: [{ type: "text", text: "a" }] },
        { type: "blockMath" },
        { type: "paragraph", attrs: { opens: false }, content: [{ type: "text", text: "b" }] },
      ],
    });
    editor.destroy();
  });

  test("a quotation that splits a paragraph with text on both sides continues the right half", () => {
    const editor = editorWith(paragraph("ab"));
    editor.commands.setTextSelection(2);
    expect(insertBlockquote(editor)).not.toBeNull();
    const content = editor.getJSON().content ?? [];
    expect(content.map((node) => node.type)).toEqual(["paragraph", "blockquote", "paragraph"]);
    expect(content[0]).toMatchObject({ content: [{ type: "text", text: "a" }] });
    expect(content[2]).toMatchObject({
      type: "paragraph",
      attrs: { continues: true },
      content: [{ type: "text", text: "b" }],
    });
    editor.destroy();
  });

  test("a split around a statement leaves the following paragraph as it was", () => {
    const editor = editorWith(paragraph("ab", true));
    editor.commands.setTextSelection(2);
    apply(editor, statement(editor), false);
    const following = editor.getJSON().content?.[2];
    expect(following).toMatchObject({ type: "paragraph", attrs: { opens: true }, content: [{ type: "text", text: "b" }] });
    editor.destroy();
  });

  test("a selected paragraph receives the block after it, and the block is selected", () => {
    const editor = editorWith(paragraph("ab"));
    const tr = editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0));
    editor.view.dispatch(tr);
    apply(editor, blockMath(editor), true);
    expect(editor.getJSON().content?.[0]).toMatchObject({ type: "paragraph", content: [{ type: "text", text: "ab" }] });
    expect(editor.getJSON().content?.[1]?.type).toBe("blockMath");
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection instanceof NodeSelection && editor.state.selection.node.type.name).toBe("blockMath");
    editor.destroy();
  });
});
