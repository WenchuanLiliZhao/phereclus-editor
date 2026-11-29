/**
 * The comments attribute, the block the chord comments, and the write.
 * An empty list is not stored. A write is one undo step, and an unchanged
 * field dispatches nothing.
 */

import { Editor, getSchema, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../../document/node.ts";
import { parseComment } from "./source.ts";
import { commentsOf, commentTarget, commentTypes, writeComment } from "./index.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { storedJSON } from "../schema/stored.ts";

function mounted(content: DocNode | string) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: tiptapExtensions(),
    content: typeof content === "string" ? content : (content as JSONContent),
  });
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
  test("every block that draws a bar accepts comments, and an empty list is not stored", () => {
    const schema = getSchema(tiptapExtensions());
    for (const name of commentTypes) {
      expect(schema.nodes[name]?.spec.attrs?.comments?.default, name).toEqual([]);
    }
    const doc: DocNode = {
      type: "doc",
      content: [
        { type: "paragraph", attrs: { comments: [" kept "] }, content: [{ type: "text", text: "A" }] },
        { type: "paragraph", content: [{ type: "text", text: "B" }] },
      ],
    };
    const { editor, element } = mounted(doc);
    const stored = storedJSON(editor);
    expect(stored.content?.[0]?.attrs?.comments).toEqual([" kept "]);
    expect(stored.content?.[1]?.attrs?.comments).toBeUndefined();
    expect(stored.content?.[1]?.attrs).toBeUndefined();
    const html = editor.getHTML();
    const paragraphs = html.match(/<p\b[^>]*>/g) ?? [];
    expect(paragraphs[0]).toContain("data-comments");
    expect(paragraphs[1]).not.toContain("data-comments");
    release(editor, element);

    const next = mounted(html);
    expect(commentsOf(next.editor.state.doc.firstChild)).toEqual([" kept "]);
    expect(commentsOf(next.editor.state.doc.child(1))).toEqual([]);
    const again = next.editor.getHTML().match(/<p\b[^>]*>/g) ?? [];
    expect(again[1]).not.toContain("data-comments");
    release(next.editor, next.element);
  });

  test("the axiom of choice comment and the elements comment are stored and readable", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../../../../fixtures/workspace");
    const choice = JSON.parse(
      readFileSync(join(root, "fieldN0tebook0aaaaaaa/bJK2mNGbWrHPAYGgzjo6y/body.json"), "utf8"),
    ).doc as DocNode;
    const elements = JSON.parse(
      readFileSync(join(root, "styleN0tebook0ddddddd/elementsPage0000eeeee/body.json"), "utf8"),
    ).doc as DocNode;
    const listed = choice.content?.[1]?.attrs?.comments;
    if (!Array.isArray(listed)) throw new Error("The axiom statement stores no comments.");
    expect(typeof listed[0]).toBe("string");
    const blocks = parseComment(String(listed[0]));
    expect(blocks.some((block) => block.type === "paragraph")).toBe(true);
    expect(blocks.some((block) => block.type === "bullet")).toBe(true);
    expect(JSON.stringify(blocks)).toContain('"type":"math"');
    expect(JSON.stringify(blocks)).toContain('"kind":"statement"');
    expect(JSON.stringify(blocks)).toContain('"kind":"external"');
    const notes = elements.content?.[0]?.attrs?.comments;
    expect(Array.isArray(notes) && notes.length > 0).toBe(true);
  });
});

describe("comment target", () => {
  test("the chord takes the innermost bar, the body when a name was aimed at, and the item for its only paragraph", () => {
    const { editor, element } = mounted(sample);
    const item = nodePos(editor, "listItem");
    const itemText = nodePos(editor, "paragraph") + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, itemText)));
    expect(commentTarget(editor.state.doc, editor.state.selection)).toBe(item);
    const selected = NodeSelection.create(editor.state.doc, nodePos(editor, "paragraph"));
    expect(commentTarget(editor.state.doc, selected)).toBe(item);

    const name = nodePos(editor, "statementName") + 1;
    const body = nodePos(editor, "paragraph", 1);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, name)));
    expect(editor.state.selection.$from.parent.textContent).toBe("Body");
    expect(commentTarget(editor.state.doc, editor.state.selection)).toBe(body);

    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, body + 1)));
    expect(commentTarget(editor.state.doc, editor.state.selection)).toBe(body);
    release(editor, element);
  });
});

describe("comment write", () => {
  test("a write appends, replaces, or removes, and an unchanged value dispatches nothing", () => {
    const { editor, element } = mounted(sample);
    const statement = nodePos(editor, "statement");
    const body = nodePos(editor, "paragraph", 1) + 1;
    editor.view.dispatch(closeHistory(editor.state.tr).insertText("X", body));

    expect(writeComment(editor, statement, commentsOf(editor.state.doc.nodeAt(statement)).length, "  hello  ")).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual(["hello"]);
    expect(writeComment(editor, statement, commentsOf(editor.state.doc.nodeAt(statement)).length, "second")).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual(["hello", "second"]);
    expect(writeComment(editor, statement, 0, "  replaced  ")).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual(["replaced", "second"]);
    expect(editor.commands.undo()).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual(["hello", "second"]);
    expect(editor.state.doc.textContent).toContain("X");

    expect(writeComment(editor, statement, 1, "   ")).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual(["hello"]);
    expect(writeComment(editor, statement, 0, "")).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual([]);
    expect(writeComment(editor, statement, -1, "no")).toBe(false);
    expect(writeComment(editor, statement, 1, "no")).toBe(false);

    let dispatched = 0;
    const count = () => {
      dispatched += 1;
    };
    editor.on("transaction", count);
    expect(writeComment(editor, statement, 0, "   ")).toBe(false);
    expect(dispatched).toBe(0);
    editor.off("transaction", count);

    expect(writeComment(editor, statement, 0, "hello")).toBe(true);
    dispatched = 0;
    editor.on("transaction", count);
    expect(writeComment(editor, statement, 0, " hello ")).toBe(false);
    editor.off("transaction", count);
    expect(dispatched).toBe(0);
    expect(editor.commands.undo()).toBe(true);
    expect(commentsOf(editor.state.doc.nodeAt(statement))).toEqual([]);
    expect(editor.state.doc.textContent).toContain("X");
    release(editor, element);
  });
});
