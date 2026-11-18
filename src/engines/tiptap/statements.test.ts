/**
 * The statements read from a document, the insertion of one, and the reading
 * of an older shape. A nested statement is still walked. A statement without
 * an id is not.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../document/node.ts";
import { ENTITY_ID_PATTERN } from "../../grammar/mentions.ts";
import { tiptapExtensions } from "./extensions.ts";
import { insertStatement, statementOccurrences, upgradeStatements } from "./statements.ts";

function editorWith(content: DocNode) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content: content as JSONContent });
}

function press(editor: Editor, key: string): boolean {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  return editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, event)) === true;
}

function caretIn(editor: Editor, type: string, which = 0) {
  let seen = 0;
  let pos: number | null = null;
  editor.state.doc.descendants((node, nodePos) => {
    if (pos !== null) return false;
    if (node.type.name !== type) return true;
    if (seen === which) {
      pos = nodePos + 1;
      return false;
    }
    seen += 1;
    return true;
  });
  if (pos === null) throw new Error(`No ${type}.`);
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
}

const statement = (id: string, content: DocNode[], name?: string): DocNode => ({
  type: "statement",
  attrs: name === undefined ? { kind: "theorem", id } : { kind: "theorem", id, name },
  content,
});

describe("statementOccurrences", () => {
  test("keeps a nested statement and skips a statement whose id is missing", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        statement("outer", [
          { type: "paragraph" },
          {
            type: "statement",
            attrs: { kind: "lemma", id: "" },
            content: [statement("inner", [{ type: "paragraph" }])],
          },
        ], "Cauchy"),
        {
          type: "statement",
          attrs: { kind: "note", id: "skipped" },
          content: [
            {
              type: "statement",
              attrs: { kind: "lemma", id: "kept" },
              content: [{ type: "paragraph" }],
            },
          ],
        },
      ],
    };
    expect(statementOccurrences(doc)).toEqual([
      { id: "outer", kind: "theorem" },
      { id: "inner", kind: "theorem" },
      { id: "kept", kind: "lemma" },
    ]);
  });
});

describe("insertStatement", () => {
  test("replaces an empty paragraph and leaves the caret in the name", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const pos = insertStatement(editor, "theorem");
    expect(pos).not.toBeNull();
    const inserted = pos === null ? null : editor.state.doc.nodeAt(pos);
    expect(inserted?.type.name).toBe("statement");
    expect(inserted?.attrs.kind).toBe("theorem");
    expect(inserted?.attrs.name).toBeUndefined();
    expect(ENTITY_ID_PATTERN.test(String(inserted?.attrs.id))).toBe(true);
    expect(inserted?.child(0).type.name).toBe("statementName");
    expect(inserted?.child(1).type.name).toBe("paragraph");
    expect(editor.state.selection.$from.parent.type.name).toBe("statementName");
    expect(JSON.stringify(editor.getJSON())).not.toContain('"number"');
    editor.commands.undo();
    expect(editor.state.doc.child(0).type.name).toBe("paragraph");
    editor.destroy();
  });

  test("deletes a slash and leaves the text that preceded it", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See /" }] }],
    });
    editor.commands.setTextSelection(6);
    const pos = insertStatement(editor, "definition", { from: 5, to: 6 });
    expect(pos).not.toBeNull();
    const content = editor.getJSON().content ?? [];
    expect(content.map((node) => node.type)).toEqual(["paragraph", "statement", "paragraph"]);
    expect(content[0]).toMatchObject({ content: [{ type: "text", text: "See " }] });
    expect(content[1]).toMatchObject({ attrs: { kind: "definition" } });
    expect(content[1]?.attrs?.name).toBeUndefined();
    editor.destroy();
  });
});

describe("upgradeStatements", () => {
  test("turns a name attribute into a name node and lifts a heading and a nested statement", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        statement(
          "outer",
          [
            { type: "paragraph", content: [{ type: "text", text: "p" }] },
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "h" }] },
            {
              type: "statement",
              attrs: { kind: "lemma", id: "inner", name: "" },
              content: [{ type: "paragraph", content: [{ type: "text", text: "q" }] }],
            },
          ],
          "A",
        ),
      ],
    };
    const upgraded = upgradeStatements(doc);
    expect(upgraded.content?.map((node) => node.type)).toEqual(["statement", "heading", "statement"]);
    expect(upgraded.content?.[0]).toMatchObject({
      attrs: { kind: "theorem", id: "outer" },
      content: [
        { type: "statementName", content: [{ type: "text", text: "A" }] },
        { type: "paragraph", content: [{ type: "text", text: "p" }] },
      ],
    });
    expect(upgraded.content?.[2]).toMatchObject({
      attrs: { kind: "lemma", id: "inner" },
      content: [
        { type: "statementName" },
        { type: "paragraph", content: [{ type: "text", text: "q" }] },
      ],
    });
    expect(upgradeStatements(upgraded)).toEqual(upgraded);
  });

  test("gives an empty body a paragraph and lifts a statement out of a block quote", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        statement("only", [
          {
            type: "blockquote",
            content: [
              {
                type: "statement",
                attrs: { kind: "definition", id: "inner" },
                content: [{ type: "paragraph" }],
              },
            ],
          },
        ]),
      ],
    };
    const upgraded = upgradeStatements(doc);
    expect(upgraded.content?.map((node) => node.type)).toEqual(["statement", "statement"]);
    expect(upgraded.content?.[0]?.content?.[1]).toMatchObject({ type: "paragraph" });
  });

  test("turns a name attribute and no children into a name and an empty paragraph", () => {
    const doc: DocNode = {
      type: "doc",
      content: [statement("only", [], "Cauchy")],
    };
    expect(upgradeStatements(doc)).toEqual({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "only" },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Cauchy" }] },
            { type: "paragraph" },
          ],
        },
      ],
    });
  });

  test("leaves a document already in the current shape unchanged", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "d" },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Limit" }] },
            { type: "paragraph", content: [{ type: "text", text: "p" }] },
            { type: "blockquote", content: [{ type: "paragraph" }] },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Next" }] },
      ],
    };
    expect(upgradeStatements(doc)).toEqual(doc);
  });
});

describe("statement keys", () => {
  test("Enter in the name moves into the body, and Backspace at its start returns", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName" },
          { type: "paragraph", content: [{ type: "text", text: "Body" }] },
        ]),
      ],
    });
    caretIn(editor, "statementName");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    expect(press(editor, "Backspace")).toBe(true);
    expect(editor.state.selection.$from.parent.type.name).toBe("statementName");
    expect(editor.state.doc.textContent).toBe("Body");
    editor.destroy();
  });

  test("ArrowUp in the name enters the paragraph above, and stays when nothing is above", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Before" }] },
        statement("t", [
          { type: "statementName", content: [{ type: "text", text: "Cauchy" }] },
          { type: "paragraph", content: [{ type: "text", text: "Body" }] },
        ]),
      ],
    });
    caretIn(editor, "statementName");
    expect(press(editor, "ArrowUp")).toBe(true);
    expect(editor.state.selection.toJSON().type).not.toBe("gapcursor");
    expect(editor.state.selection.$from.parent.textContent).toBe("Before");
    editor.destroy();

    const first = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName", content: [{ type: "text", text: "Cauchy" }] },
          { type: "paragraph" },
        ]),
      ],
    });
    caretIn(first, "statementName");
    expect(press(first, "ArrowUp")).toBe(true);
    expect(first.state.selection.toJSON().type).not.toBe("gapcursor");
    expect(first.state.selection.$from.parent.type.name).toBe("statementName");
    first.destroy();
  });

  test("Enter on the last empty paragraph leaves, and one undo restores it", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName" },
          { type: "paragraph", content: [{ type: "text", text: "One" }] },
        ]),
      ],
    });
    caretIn(editor, "paragraph");
    editor.commands.setTextSelection(editor.state.selection.$from.end());
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("statement");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).not.toBe("statement");
    expect(editor.state.doc.child(0).type.name).toBe("statement");
    editor.commands.undo();
    expect(editor.state.selection.$from.node(-1).type.name).toBe("statement");
    editor.destroy();
  });

  test("the only body block stays, and a following empty paragraph is reused", () => {
    const editor = editorWith({
      type: "doc",
      content: [statement("t", [{ type: "statementName" }, { type: "paragraph" }])],
    });
    caretIn(editor, "paragraph");
    const before = editor.state.doc.childCount;
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.doc.child(0).childCount).toBe(2);
    expect(editor.state.doc.childCount).toBe(before);
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.depth).toBe(1);
    editor.destroy();
  });

  test("Enter on a middle empty paragraph does not split the statement", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName" },
          { type: "paragraph" },
          { type: "paragraph", content: [{ type: "text", text: "End" }] },
        ]),
      ],
    });
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(0).type.name).toBe("statement");
    expect(editor.state.doc.child(0).attrs.id).toBe("t");
    editor.destroy();
  });

  test("the first Enter after a block formula opens a paragraph, and the second leaves", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName" },
          { type: "blockMath", attrs: { latex: "x" } },
          { type: "paragraph" },
        ]),
      ],
    });
    caretIn(editor, "paragraph");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.parent.attrs.opens).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("statement");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.depth).toBe(1);
    editor.destroy();
  });

  test("a block quote cannot gain a statement", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "blockquote", content: [{ type: "paragraph" }] }] });
    const inserted = editor.commands.insertContent({
      type: "statement",
      attrs: { kind: "theorem", id: "no" },
      content: [{ type: "statementName" }, { type: "paragraph" }],
    });
    expect(inserted).toBe(true);
    const quote = editor.getJSON().content?.find((node) => node.type === "blockquote");
    expect(JSON.stringify(quote)).not.toContain('"type":"statement"');
    editor.destroy();
  });

  test("a statement pasted into a statement becomes its body", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName" },
          { type: "paragraph", content: [{ type: "text", text: "Here" }] },
        ]),
      ],
    });
    caretIn(editor, "paragraph");
    const inner = editor.schema.node("statement", { kind: "lemma", id: "pasted" }, [
      editor.schema.node("statementName"),
      editor.schema.node("paragraph", null, [editor.schema.text("Inside")]),
    ]);
    const slice = new Slice(Fragment.from(inner), 0, 0);
    const next = editor.view.someProp("transformPasted", (transform) => transform(slice, editor.view, false));
    expect(next).toBeTruthy();
    let sawStatement = false;
    next?.content.descendants((node) => {
      if (node.type.name === "statement") sawStatement = true;
    });
    expect(sawStatement).toBe(false);
    expect(next?.content.firstChild?.textContent).toBe("Inside");
    editor.destroy();
  });

  test("three dollars in a name stay text", () => {
    const editor = editorWith({
      type: "doc",
      content: [statement("t", [{ type: "statementName" }, { type: "paragraph" }])],
    });
    caretIn(editor, "statementName");
    const from = editor.state.selection.from;
    const applied = editor.view.someProp("handleTextInput", (handle) =>
      handle(editor.view, from, from, "$$$a$$$", () => editor.state.tr),
    );
    expect(applied).not.toBe(true);
    expect(JSON.stringify(editor.getJSON())).not.toContain("blockMath");
    editor.destroy();
  });
});
