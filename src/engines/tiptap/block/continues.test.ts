/**
 * The paragraph that continues a preceding block.
 */

import type { JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { editorWith, press } from "../math/testing.ts";
import { storedJSON } from "../schema/stored.ts";

function list(text = "Item"): JSONContent {
  return {
    type: "bulletList",
    content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }],
  };
}

function followedBy(block: JSONContent, text = "After"): JSONContent {
  return {
    type: "doc",
    content: [block, { type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function caretAtFollowingParagraph(editor: ReturnType<typeof editorWith>, block: string) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (node.type.name !== block) return;
    const next = editor.state.doc.nodeAt(position + node.nodeSize);
    if (next?.type.name === "paragraph") pos = position + node.nodeSize + 1;
    return false;
  });
  editor.commands.setTextSelection(pos);
}

function caretAtText(editor: ReturnType<typeof editorWith>, text: string) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (node.isTextblock && node.textContent === text) pos = position + 1;
  });
  editor.commands.setTextSelection(pos);
}

function continuesAnywhere(editor: ReturnType<typeof editorWith>): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    if (node.attrs.continues === true) found = true;
  });
  return found;
}

describe("paragraph continues", () => {
  test("Backspace marks a written paragraph after a list, and the next Backspace joins", () => {
    /* A later paragraph stays, so the join is not replaced by the paragraph a final block receives. */
    const editor = editorWith({
      type: "doc",
      content: [list(), { type: "paragraph", content: [{ type: "text", text: "After" }] }, { type: "paragraph", content: [{ type: "text", text: "Tail" }] }],
    });
    caretAtFollowingParagraph(editor, "bulletList");
    const before = editor.state.doc.childCount;
    press(editor, "Backspace");
    const paragraph = editor.state.doc.child(1);
    expect(paragraph.type.name).toBe("paragraph");
    expect(paragraph.attrs.continues).toBe(true);
    expect(paragraph.textContent).toBe("After");
    expect(editor.state.doc.child(0).type.name).toBe("bulletList");
    expect(editor.state.doc.child(0).textContent).toBe("Item");
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    expect(editor.state.doc.childCount).toBe(before);

    press(editor, "Backspace");
    expect(editor.state.doc.childCount).toBeLessThan(before);
    editor.commands.undo();
    expect(editor.state.doc.childCount).toBe(before);
    expect(editor.state.doc.child(1).attrs.continues).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("After");
    expect(editor.state.doc.child(0).textContent).toBe("Item");
    editor.destroy();
  });

  test("Enter at the start of a continuation clears continues", () => {
    const editor = editorWith({
      type: "doc",
      content: [list(), { type: "paragraph", attrs: { continues: true }, content: [{ type: "text", text: "After" }] }],
    });
    caretAtFollowingParagraph(editor, "bulletList");
    press(editor, "Enter");
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(1).attrs.continues).toBe(false);
    expect(editor.state.doc.child(1).textContent).toBe("After");
    editor.commands.undo();
    expect(editor.state.doc.child(1).attrs.continues).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("After");
    editor.destroy();
  });

  test.each([
    {
      name: "blockquote",
      label: "a blockquote",
      block: { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted" }] }] },
    },
    {
      name: "codeBlock",
      label: "a code block",
      block: { type: "codeBlock", content: [{ type: "text", text: "x = 1" }] },
    },
    {
      name: "statement",
      label: "a statement",
      block: {
        type: "statement",
        attrs: { kind: "theorem", id: "t" },
        content: [{ type: "statementName" }, { type: "paragraph", content: [{ type: "text", text: "Body" }] }],
      },
    },
    {
      name: "environment",
      label: "an environment",
      block: {
        type: "environment",
        attrs: { kind: "proof" },
        content: [{ type: "environmentHead" }, { type: "paragraph", content: [{ type: "text", text: "Body" }] }],
      },
    },
  ])("Backspace marks a written paragraph after $label", ({ name, block }) => {
    const editor = editorWith(followedBy(block));
    caretAtFollowingParagraph(editor, name);
    press(editor, "Backspace");
    const paragraph = editor.state.doc.child(1);
    expect(paragraph.attrs.continues).toBe(true);
    expect(paragraph.textContent).toBe("After");
    expect(editor.state.doc.child(0).type.name).toBe(name);
    editor.destroy();
  });

  test("Backspace does not mark an empty paragraph or a paragraph after a block that does not precede", () => {
    const cases: JSONContent[] = [
      { type: "doc", content: [list(), { type: "paragraph" }] },
      followedBy({
        type: "table",
        content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }],
      }),
      followedBy({
        type: "figure",
        attrs: { form: "builtin", kind: "circle", src: "" },
        content: [{ type: "figcaption", content: [{ type: "text", text: "Caption" }] }],
      }),
      followedBy({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] }),
      followedBy({ type: "horizontalRule" }),
      followedBy({ type: "paragraph", content: [{ type: "text", text: "Before" }] }),
    ];
    for (const content of cases) {
      const editor = editorWith(content);
      const doc = editor.state.doc;
      let pos = 0;
      for (let index = 0; index < doc.childCount - 1; index += 1) pos += doc.child(index).nodeSize;
      editor.commands.setTextSelection(pos + 1);
      press(editor, "Backspace");
      expect(continuesAnywhere(editor)).toBe(false);
      editor.destroy();
    }
  });

  test("Backspace does not mark a paragraph that follows a nested list inside a list item", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Outer" }] },
                {
                  type: "bulletList",
                  content: [
                    { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Inner" }] }] },
                  ],
                },
                { type: "paragraph", content: [{ type: "text", text: "After" }] },
              ],
            },
          ],
        },
      ],
    });
    caretAtText(editor, "After");
    press(editor, "Backspace");
    expect(continuesAnywhere(editor)).toBe(false);
    editor.destroy();
  });

  test("Enter at the end of a continuation leaves the new paragraph unmarked", () => {
    const editor = editorWith({
      type: "doc",
      content: [list(), { type: "paragraph", attrs: { continues: true }, content: [{ type: "text", text: "After" }] }],
    });
    let pos = -1;
    editor.state.doc.descendants((node, position) => {
      if (pos >= 0) return false;
      if (node.type.name === "paragraph" && node.attrs.continues === true) pos = position + node.nodeSize - 1;
    });
    editor.commands.setTextSelection(pos);
    press(editor, "Enter");
    expect(editor.state.doc.childCount).toBe(3);
    expect(editor.state.doc.child(1).attrs.continues).toBe(true);
    expect(editor.state.doc.child(1).textContent).toBe("After");
    expect(editor.state.doc.child(2).type.name).toBe("paragraph");
    expect(editor.state.doc.child(2).attrs.continues).toBe(false);
    expect(editor.state.doc.child(2).textContent).toBe("");
    const stored = storedJSON(editor).content ?? [];
    expect(stored[2]?.attrs?.continues).toBeUndefined();
    editor.destroy();
  });

  test("storedJSON drops false and keeps true, and data-continues round-trips", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        list(),
        { type: "paragraph", attrs: { continues: true }, content: [{ type: "text", text: "After" }] },
        { type: "paragraph", content: [{ type: "text", text: "Plain" }] },
      ],
    });
    const stored = storedJSON(editor).content ?? [];
    expect(stored[1]).toMatchObject({
      type: "paragraph",
      attrs: { continues: true },
      content: [{ type: "text", text: "After" }],
    });
    expect(stored[2]?.attrs?.continues).toBeUndefined();
    expect(editor.getHTML()).toContain('data-continues="true"');

    editor.commands.setContent('<p data-continues="true">where</p>');
    expect(editor.state.doc.firstChild?.attrs.continues).toBe(true);
    const html = editor.getHTML();
    expect(html).toContain('data-continues="true"');
    editor.commands.setContent(html);
    expect(editor.state.doc.firstChild?.attrs.continues).toBe(true);
    expect(editor.state.doc.firstChild?.textContent).toBe("where");
    expect(storedJSON(editor).content?.[0]?.attrs?.continues).toBe(true);

    editor.commands.setContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Plain" }] }] });
    expect(editor.state.doc.firstChild?.attrs.continues).toBe(false);
    expect(storedJSON(editor).content?.[0]?.attrs?.continues).toBeUndefined();
    expect(editor.getHTML()).not.toContain("data-continues");
    editor.destroy();
  });
});
