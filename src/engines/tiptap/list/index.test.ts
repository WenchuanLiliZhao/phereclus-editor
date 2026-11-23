/**
 * The marks computed for the items of a document, and the markers that start a list.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { bindListLabels, defaultListLabels } from "../../../notation/lists.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { listMarks } from "./marks.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions(), content });
}

function paragraph(text: string): JSONContent {
  return { type: "paragraph", content: [{ type: "text", text }] };
}

function item(text: string, label?: string): JSONContent {
  return {
    type: "listItem",
    ...(label ? { attrs: { label } } : {}),
    content: [paragraph(text)],
  };
}

function marksOf(content: JSONContent): string[] {
  const editor = editorWith(content);
  const marks = listMarks(editor.state.doc, defaultListLabels()).map((mark) => mark.mark);
  editor.destroy();
  return marks;
}

describe("listMarks", () => {
  test("numbers each depth from the default, and a bullet outside an ordered list does not change that depth", () => {
    expect(
      marksOf({
        type: "doc",
        content: [
          {
            type: "orderedList",
            content: [
              {
                type: "listItem",
                content: [
                  paragraph("Outer"),
                  { type: "orderedList", content: [item("Second"), item("Second again")] },
                ],
              },
              item("Next"),
            ],
          },
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [paragraph("Bullet"), { type: "orderedList", content: [item("Inside")] }],
              },
            ],
          },
        ],
      }),
    ).toEqual(["1.", "(a)", "(b)", "2.", "1."]);
  });

  test("starts where it is asked, continues a list of the same label, and an item label does not advance the count", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "orderedList",
          attrs: { start: 3, label: "P1.", font: "bold" },
          content: [item("Three"), item("Note", "Note."), item("Four")],
        },
        { type: "orderedList", attrs: { label: "(i)" }, content: [item("Other")] },
        { type: "orderedList", attrs: { label: "P1.", font: "bold", resume: true }, content: [item("Five")] },
      ],
    });
    const marks = listMarks(editor.state.doc, defaultListLabels());
    expect(marks.map((mark) => mark.mark)).toEqual(["P3.", "Note.", "P4.", "(i)", "P5."]);
    expect(marks.map((mark) => mark.font)).toEqual(["bold", "bold", "bold", null, "bold"]);
    expect(marks.every((mark) => editor.state.doc.nodeAt(mark.pos)?.type.name === "listItem")).toBe(true);
    const drawn = editor.view.dom.querySelector("ol > li");
    expect(drawn?.getAttribute("data-mark")).toBe("P3.");
    expect(drawn?.getAttribute("data-mark-font")).toBe("bold");
    editor.destroy();
  });

  test("reads an HTML list type when the list stores no label", () => {
    expect(
      marksOf({
        type: "doc",
        content: [{ type: "orderedList", attrs: { type: "i" }, content: [item("One"), item("Two")] }],
      }),
    ).toEqual(["i.", "ii."]);
  });

  test("a changed folder label is drawn again", () => {
    bindListLabels(defaultListLabels());
    const editor = editorWith({
      type: "doc",
      content: [{ type: "orderedList", content: [item("One")] }],
    });
    expect(editor.view.dom.querySelector("li")?.getAttribute("data-mark")).toBe("1.");
    bindListLabels({
      enumerate: [
        { label: "A1", font: null },
        { label: "(a)", font: null },
        { label: "i.", font: null },
        { label: "A.", font: null },
      ],
    });
    editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
    expect(editor.view.dom.querySelector("li")?.getAttribute("data-mark")).toBe("A1");
    bindListLabels(defaultListLabels());
    editor.destroy();
  });
});

function typeAt(editor: Editor, at: number, text: string) {
  editor.commands.setTextSelection(at);
  const view = editor.view;
  const handled = view.someProp("handleTextInput", (handler) => handler(view, at, at, text, () => view.state.tr)) ?? false;
  if (!handled) view.dispatch(view.state.tr.insertText(text, at, at));
}

describe("ordered list input", () => {
  test("a marker wraps the line, and a word that only looks like one does not", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(editor, 1, "(i) ");
    const list = editor.state.doc.firstChild;
    expect(list?.type.name).toBe("orderedList");
    expect(list?.attrs.label).toBe("(i)");
    expect(list?.attrs.start).toBe(1);
    editor.destroy();

    const letters = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(letters, 1, "(a) ");
    expect(letters.state.doc.firstChild?.attrs.label).toBe("(a)");
    expect(letters.state.doc.firstChild?.attrs.start).toBe(1);
    letters.destroy();

    const prose = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(prose, 1, "A. ");
    expect(prose.state.doc.firstChild?.type.name).toBe("paragraph");
    expect(prose.state.doc.textContent).toBe("A. ");
    prose.destroy();

    const closed = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(closed, 1, "(abc) ");
    expect(closed.state.doc.firstChild?.type.name).toBe("paragraph");
    closed.destroy();
  });

  test("the marker of the depth is not stored, and the next number joins the list", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(editor, 1, "1. ");
    expect(editor.state.doc.firstChild?.attrs.label).toBeNull();
    expect(editor.state.doc.firstChild?.attrs.start).toBe(1);
    const at = editor.state.doc.content.size - 1;
    typeAt(editor, at, "2. ");
    expect(editor.state.doc.firstChild?.type.name).toBe("orderedList");
    expect(editor.state.doc.firstChild?.childCount).toBe(2);
    editor.destroy();
  });

  test("a parenthesis and a digit wrap the line", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(editor, 1, "1) ");
    expect(editor.state.doc.firstChild?.attrs.label).toBe("1)");
    expect(editor.state.doc.firstChild?.attrs.start).toBe(1);
    editor.destroy();

    const wrapped = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    typeAt(wrapped, 1, "(1) ");
    expect(wrapped.state.doc.firstChild?.attrs.label).toBe("(1)");
    wrapped.destroy();
  });
});
