/**
 * The comment attribute, the block the chord comments, and the write.
 * An empty comment is not stored. A write is one undo step, and an unchanged
 * field dispatches nothing.
 */

import { Editor, getSchema, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../document/node.ts";
import { parseComment } from "./comment-source.ts";
import { commentOf, commentTarget, commentTypes, writeComment } from "./comment.ts";
import { tiptapExtensions } from "./extensions.ts";
import { storedJSON } from "./stored.ts";

function mounted(content: DocNode) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({ element, extensions: tiptapExtensions(), content: content as JSONContent });
  return { editor, element };
}

function release(editor: Editor, element: HTMLElement) {
  editor.destroy();
  element.remove();
}

function nodePos(editor: Editor, type: string, which = 0): number {
  let seen = 0;
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== type) return;
    if (seen === which) {
      found = pos;
      return false;
    }
    seen += 1;
    return;
  });
  if (found === null) throw new Error(`No ${type} at ${which}.`);
  return found;
}

const sample: DocNode = {
  type: "doc",
  content: [
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }],
        },
      ],
    },
    {
      type: "statement",
      attrs: { kind: "theorem", id: "theorem0000000000000" },
      content: [
        { type: "statementName", content: [{ type: "text", text: "Name" }] },
        { type: "paragraph", content: [{ type: "text", text: "Body" }] },
      ],
    },
  ],
};

describe("comment attribute", () => {
  test("every block that draws a bar accepts a comment, and an empty one is not stored", () => {
    const schema = getSchema(tiptapExtensions());
    for (const name of commentTypes) {
      expect(schema.nodes[name]?.spec.attrs?.comment?.default, name).toBe("");
    }
    const doc: DocNode = {
      type: "doc",
      content: [
        { type: "paragraph", attrs: { comment: " kept " }, content: [{ type: "text", text: "A" }] },
        { type: "paragraph", content: [{ type: "text", text: "B" }] },
      ],
    };
    const { editor, element } = mounted(doc);
    const stored = storedJSON(editor);
    expect(stored.content?.[0]?.attrs?.comment).toBe(" kept ");
    expect(stored.content?.[1]?.attrs?.comment).toBeUndefined();
    expect(stored.content?.[1]?.attrs).toBeUndefined();
    release(editor, element);
  });

  test("the axiom of choice comment and the elements comment are stored and readable", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../../../test-workspace");
    const choice = JSON.parse(
      readFileSync(join(root, "fieldN0tebook0aaaaaaa/bJK2mNGbWrHPAYGgzjo6y/body.json"), "utf8"),
    ).doc as DocNode;
    const elements = JSON.parse(
      readFileSync(join(root, "styleN0tebook0ddddddd/elementsPage0000eeeee/body.json"), "utf8"),
    ).doc as DocNode;
    const comment = choice.content?.[1]?.attrs?.comment;
    expect(typeof comment).toBe("string");
    const blocks = parseComment(String(comment));
    expect(blocks.some((block) => block.type === "field")).toBe(true);
    expect(blocks.some((block) => block.type === "bullet")).toBe(true);
    expect(JSON.stringify(blocks)).toContain('"type":"math"');
    expect(JSON.stringify(blocks)).toContain('"kind":"statement"');
    expect(JSON.stringify(blocks)).toContain('"kind":"external"');
    expect(typeof elements.content?.[0]?.attrs?.comment).toBe("string");
  });
});

describe("comment target", () => {
  test("the chord takes the innermost bar, the statement for a name, and the item for its only paragraph", () => {
    const { editor, element } = mounted(sample);
    const item = nodePos(editor, "listItem");
    const itemText = nodePos(editor, "paragraph") + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, itemText)));
    expect(commentTarget(editor.state.doc, editor.state.selection)).toBe(item);
    const selected = NodeSelection.create(editor.state.doc, nodePos(editor, "paragraph"));
    expect(commentTarget(editor.state.doc, selected)).toBe(item);

    const statement = nodePos(editor, "statement");
    const name = nodePos(editor, "statementName") + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, name)));
    expect(commentTarget(editor.state.doc, editor.state.selection)).toBe(statement);

    const body = nodePos(editor, "paragraph", 1);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, body + 1)));
    expect(commentTarget(editor.state.doc, editor.state.selection)).toBe(body);
    release(editor, element);
  });
});

describe("comment write", () => {
  test("the write drops the ends, is one undo step, and an unchanged field dispatches nothing", () => {
    const { editor, element } = mounted(sample);
    const statement = nodePos(editor, "statement");
    const body = nodePos(editor, "paragraph", 1) + 1;
    editor.view.dispatch(closeHistory(editor.state.tr).insertText("X", body));
    expect(writeComment(editor, statement, "  hello  ")).toBe(true);
    expect(commentOf(editor.state.doc.nodeAt(statement))).toBe("hello");
    expect(editor.commands.undo()).toBe(true);
    expect(commentOf(editor.state.doc.nodeAt(statement))).toBe("");
    expect(editor.state.doc.textContent).toContain("X");

    expect(writeComment(editor, statement, "hello")).toBe(true);
    let dispatched = 0;
    const count = () => {
      dispatched += 1;
    };
    editor.on("transaction", count);
    expect(writeComment(editor, statement, " hello ")).toBe(false);
    editor.off("transaction", count);
    expect(dispatched).toBe(0);
    expect(editor.commands.undo()).toBe(true);
    expect(commentOf(editor.state.doc.nodeAt(statement))).toBe("");
    expect(editor.state.doc.textContent).toContain("X");
    release(editor, element);
  });
});
