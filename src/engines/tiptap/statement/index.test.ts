/**
 * The statements read from a document, the insertion of one, and the reading
 * of an older shape. A nested statement is still walked. A statement without
 * an id is not.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { Fragment, Slice, type Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, test } from "vitest";
import type { DocNode } from "../../../document/node.ts";
import { ENTITY_ID_PATTERN } from "../../../grammar/mentions.ts";
import { statementKindSet } from "../../../notation/notation.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { storedJSON } from "../schema/stored.ts";
import {
  caretInBody,
  insertStatement,
  openedSelection,
  publishStatementTargets,
  readStatementTargets,
  statementDoc,
  statementOccurrences,
  upgradeStatements,
  type StatementTarget,
} from "./index.ts";

function editorWith(content: DocNode | string) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({
    element,
    extensions: tiptapExtensions(),
    content: typeof content === "string" ? content : (content as JSONContent),
  });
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

function pasted(editor: Editor, slice: Slice): Slice | null | undefined {
  return editor.view.someProp("transformPasted", (transform) => transform(slice, editor.view, false));
}

function statementNode(editor: Editor, kind: string, id: string, aliases: string[] = [], text = "Copied"): ProseNode {
  return editor.schema.node("statement", { kind, id, aliases }, [
    editor.schema.node("statementName"),
    editor.schema.node("paragraph", null, text === "" ? undefined : [editor.schema.text(text)]),
  ]);
}

function targetOf(id: string, numeral = ""): StatementTarget {
  return {
    id,
    kind: "theorem",
    numeral,
    name: [],
    nameText: "",
    aliases: [],
    pageId: "p",
    pageTitle: "Page",
  };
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
          attrs: { kind: "aside", id: "skipped" },
          content: [
            {
              type: "statement",
              attrs: { kind: "lemma", id: "kept" },
              content: [{ type: "paragraph" }],
            },
          ],
        },
        {
          type: "statement",
          attrs: { kind: "lemma", id: "formula" },
          content: [
            { type: "statementName", content: [{ type: "inlineMath", attrs: { latex: "a+b" } }] },
            { type: "paragraph" },
          ],
        },
        {
          type: "statement",
          attrs: { kind: "definition", id: "alias", aliases: ["CS"] },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Limit" }] },
            { type: "paragraph" },
          ],
        },
      ],
    };
    expect(statementOccurrences(doc)).toEqual([
      { id: "outer", kind: "theorem", name: [{ text: "Cauchy" }], nameText: "Cauchy", aliases: [] },
      { id: "inner", kind: "theorem", name: [], nameText: "", aliases: [] },
      { id: "kept", kind: "lemma", name: [], nameText: "", aliases: [] },
      { id: "formula", kind: "lemma", name: [{ latex: "a+b" }], nameText: "a+b", aliases: [] },
      { id: "alias", kind: "definition", name: [{ text: "Limit" }], nameText: "Limit", aliases: ["CS"] },
    ]);
  });

  test("indexes a custom environment when the notebook allows it, and skips it otherwise", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "claim", id: "p1" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t1" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    };
    const allowed = statementKindSet([
      { id: "claim", label: "Claim", description: "", counter: { relation: "page" }, body: "normal" },
    ]);
    expect(statementOccurrences(doc, allowed).map((item) => item.id)).toEqual(["p1", "t1"]);
    expect(statementOccurrences(doc).map((item) => item.id)).toEqual(["t1"]);
  });
});

describe("statementDoc", () => {
  const theorem: DocNode = {
    type: "statement",
    attrs: { kind: "theorem", id: "t1" },
    content: [
      { type: "statementName", content: [{ type: "text", text: "Cauchy" }] },
      { type: "paragraph", content: [{ type: "text", text: "Body." }] },
    ],
  };
  const page: DocNode = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Before." }] },
      { type: "blockquote", content: [theorem] },
      { type: "paragraph", content: [{ type: "text", text: "After." }] },
    ],
  };

  test("lifts the statement with that id, wherever it stands, into a document of its own", () => {
    expect(statementDoc(page, "t1")).toEqual({ type: "doc", content: [theorem] });
  });

  test("answers null when the page has no statement with that id", () => {
    expect(statementDoc(page, "absent")).toBeNull();
  });
});

describe("openedSelection", () => {
  test("opens in the body, whether the name is empty or already holds text", () => {
    const empty = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "s" },
          content: [
            { type: "statementName" },
            { type: "paragraph", content: [{ type: "text", text: "Let X be a set." }] },
          ],
        },
      ],
    });
    expect(empty.state.selection.$from.parent.type.name).toBe("statementName");
    const intoBody = openedSelection(empty.state);
    expect(intoBody).not.toBeNull();
    if (intoBody) empty.view.dispatch(empty.state.tr.setSelection(intoBody));
    expect(empty.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(empty.state.selection.$from.parent.textContent).toBe("Let X be a set.");
    empty.destroy();

    const named = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "s" },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Topology" }] },
            { type: "paragraph", content: [{ type: "text", text: "Body" }] },
          ],
        },
      ],
    });
    expect(named.state.selection.$from.parent.type.name).toBe("statementName");
    const namedBody = openedSelection(named.state);
    expect(namedBody).not.toBeNull();
    if (namedBody) named.view.dispatch(named.state.tr.setSelection(namedBody));
    expect(named.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(named.state.selection.$from.parent.textContent).toBe("Body");
    named.destroy();
  });

  test("opens in the first item when the body starts with a list, and selects a formula", () => {
    const listed = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "s" },
          content: [
            { type: "statementName" },
            {
              type: "orderedList",
              content: [
                { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] },
              ],
            },
          ],
        },
      ],
    });
    expect(listed.state.selection.$from.parent.type.name).toBe("statementName");
    listed.view.dispatch(listed.state.tr.setMeta("addToHistory", false));
    expect(listed.state.selection).toBeInstanceOf(TextSelection);
    expect(listed.state.selection.$from.parent.textContent).toBe("One");
    listed.destroy();

    const opened = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "s" },
          content: [
            { type: "statementName" },
            {
              type: "bulletList",
              content: [
                { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] },
              ],
            },
          ],
        },
      ],
    });
    const intoItem = openedSelection(opened.state);
    expect(intoItem).toBeInstanceOf(TextSelection);
    if (intoItem) opened.view.dispatch(opened.state.tr.setSelection(intoItem));
    expect(opened.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(opened.state.selection.$from.parent.textContent).toBe("One");
    opened.destroy();

    const formula = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "s" },
          content: [{ type: "statementName" }, { type: "blockMath", attrs: { latex: "x" } }],
        },
      ],
    });
    const intoFormula = openedSelection(formula.state);
    expect(intoFormula).toBeInstanceOf(NodeSelection);
    expect(intoFormula instanceof NodeSelection && intoFormula.node.type.name).toBe("blockMath");
    formula.destroy();
  });
});

describe("caretInBody", () => {
  test("is true in a body paragraph and in a list inside that body, and a caret aimed at a title moves there", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Above." }] },
        {
          type: "statement",
          attrs: { kind: "definition", id: "s" },
          content: [
            { type: "statementName" },
            { type: "paragraph", content: [{ type: "text", text: "Let X be a set." }] },
            {
              type: "bulletList",
              content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "item" }] }] }],
            },
          ],
        },
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [{ type: "environmentHead" }, { type: "paragraph", content: [{ type: "text", text: "Done." }] }],
        },
      ],
    });
    caretIn(editor, "paragraph", 0);
    expect(caretInBody(editor.state)).toBe(false);
    caretIn(editor, "statementName");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(caretInBody(editor.state)).toBe(true);
    caretIn(editor, "paragraph", 1);
    expect(caretInBody(editor.state)).toBe(true);
    caretIn(editor, "paragraph", 2);
    expect(caretInBody(editor.state)).toBe(true);
    caretIn(editor, "environmentHead");
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(caretInBody(editor.state)).toBe(true);
    caretIn(editor, "paragraph", 3);
    expect(caretInBody(editor.state)).toBe(true);
    editor.destroy();
  });
});

describe("insertStatement", () => {
  test("inserts a custom environment when the notebook allows that kind", () => {
    const allowed = statementKindSet([
      { id: "claim", label: "Claim", description: "", counter: { relation: "page" }, body: "normal" },
    ]);
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    expect(insertStatement(editor, "claim")).toBeNull();
    const pos = insertStatement(editor, "claim", undefined, allowed);
    expect(pos).not.toBeNull();
    const inserted = pos === null ? null : editor.state.doc.nodeAt(pos);
    expect(inserted?.attrs.kind).toBe("claim");
  });

  test("replaces an empty paragraph and leaves the caret in the body", () => {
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
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(JSON.stringify(editor.getJSON())).not.toContain('"number"');
    editor.commands.undo();
    expect(editor.state.doc.child(0).type.name).toBe("paragraph");
    editor.destroy();
  });

  test("deletes a backslash and leaves the text that preceded it", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See \\" }] }],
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

  test("drops a stored qed and the space before it, and the page still opens", () => {
    const stored: DocNode = {
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [
            { type: "environmentHead" },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Done. " },
                { type: "qed", attrs: { kind: "end" } },
              ],
            },
          ],
        },
      ],
    };
    const upgraded = upgradeStatements(stored);
    expect(JSON.stringify(upgraded)).not.toContain('"qed"');
    expect(upgraded.content?.[0]?.content?.[1]?.content?.[0]?.text).toBe("Done.");
    const editor = editorWith(upgraded);
    expect(editor.state.doc.textContent).toBe("Done.");
    expect(editor.view.dom.querySelector("[data-qed]")).not.toBeNull();
    editor.destroy();
  });

  test("keeps a non-empty aliases list", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t", aliases: ["CS"], name: "Cauchy" },
          content: [{ type: "paragraph", content: [{ type: "text", text: "Body" }] }],
        },
      ],
    };
    const upgraded = upgradeStatements(doc);
    expect(upgraded.content?.[0]?.attrs).toEqual({ kind: "theorem", id: "t", aliases: ["CS"] });
    expect(statementOccurrences(upgraded)).toEqual([
      { id: "t", kind: "theorem", name: [{ text: "Cauchy" }], nameText: "Cauchy", aliases: ["CS"] },
    ]);
    const older = upgradeStatements({
      type: "doc",
      content: [statement("only", [{ type: "paragraph" }])],
    });
    expect(older.content?.[0]?.attrs).toEqual({ kind: "theorem", id: "only" });
  });

  test("keeps a comment on a statement", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t", comments: [" a note "] },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    };
    expect(upgradeStatements(doc).content?.[0]?.attrs?.comments).toEqual([" a note "]);
  });
});

describe("statement keys", () => {
  test("a selection placed in the name moves into the body, and text the browser writes into the name goes to the caret", () => {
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
    expect(editor.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(editor.state.selection.$from.parent.textContent).toBe("Body");
    let namePos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (namePos < 0 && node.type.name === "statementName") namePos = pos + 1;
    });
    const refused = editor.view.someProp("handleTextInput", (handle) =>
      handle(editor.view, namePos, namePos, "X", () => editor.state.tr),
    );
    expect(refused).toBe(true);
    expect(editor.state.doc.textContent).toBe("BeforeCauchyXBody");
    expect(editor.state.selection.$from.parent.textContent).toBe("XBody");
    editor.destroy();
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

  test("Enter in a list inside a statement leaves the list, and the next Enter leaves the statement", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [
          { type: "statementName" },
          {
            type: "bulletList",
            content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }] }],
          },
        ]),
      ],
    });
    caretIn(editor, "paragraph");
    editor.commands.setTextSelection(editor.state.selection.$from.end());
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("listItem");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.node(-1).type.name).toBe("statement");
    expect(editor.state.selection.$from.parent.textContent).toBe("");
    expect(press(editor, "Enter")).toBe(true);
    expect(editor.state.selection.$from.depth).toBe(1);
    expect(editor.state.doc.child(0).type.name).toBe("statement");
    expect(editor.state.doc.child(0).textContent).toBe("Item");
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

});

describe("stored statement aliases", () => {
  test("omits an empty aliases list and keeps a list that has a word", () => {
    const empty = editorWith({
      type: "doc",
      content: [statement("t", [{ type: "statementName" }, { type: "paragraph" }])],
    });
    expect(storedJSON(empty).content?.[0]?.attrs).toEqual({ kind: "theorem", id: "t" });
    expect(empty.getHTML()).not.toContain("data-statement-aliases");
    empty.destroy();

    const named = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t", aliases: ["CS"] },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    });
    expect(storedJSON(named).content?.[0]?.attrs).toEqual({ kind: "theorem", id: "t", aliases: ["CS"] });
    expect(named.getHTML()).toContain("data-statement-aliases");
    expect(named.getHTML()).toContain("CS");
    named.destroy();
  });

  test("a value that is not a list of strings is stored as an empty list", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    editor.commands.setContent({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t", aliases: "CS" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    });
    expect(editor.state.doc.child(0).attrs.aliases).toEqual([]);
    expect(storedJSON(editor).content?.[0]?.attrs?.aliases).toBeUndefined();
    editor.destroy();

    const html = editorWith(
      '<div data-statement="" data-statement-kind="lemma" data-statement-id="t" data-statement-aliases="nope"><div data-statement-name=""></div><p></p></div>',
    );
    expect(html.state.doc.child(0).attrs.aliases).toEqual([]);
    html.destroy();
  });
});

describe("statement references", () => {
  test("stores full when the form is not one of the three", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    editor.commands.setContent({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "statementRef", attrs: { target: "s", form: "short" } }],
        },
      ],
    });
    const ref = editor.state.doc.child(0).child(0);
    expect(ref.type.name).toBe("statementRef");
    expect(ref.attrs).toEqual({ target: "s", form: "full" });
    expect(editor.getHTML()).toContain('data-statement-ref="s"');
    expect(editor.getHTML()).not.toContain("data-form");
    editor.destroy();

    const named = editorWith('<p><span data-statement-ref="s" data-form="name"></span></p>');
    expect(named.state.doc.child(0).child(0).attrs).toEqual({ target: "s", form: "name" });
    expect(named.getHTML()).toContain('data-form="name"');
    named.destroy();

    const invalid = editorWith('<p><span data-statement-ref="s" data-form="nope"></span></p>');
    expect(invalid.state.doc.child(0).child(0).attrs).toEqual({ target: "s", form: "full" });
    invalid.destroy();
  });
});

describe("statement paste ids", () => {
  test("a copied statement draws a new id and keeps its kind and aliases", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t", aliases: ["Keep"] },
          content: [
            { type: "statementName" },
            { type: "paragraph", content: [{ type: "text", text: "Body" }] },
          ],
        },
        { type: "paragraph" },
      ],
    });
    caretIn(editor, "paragraph", 1);
    const slice = new Slice(Fragment.from(statementNode(editor, "lemma", "t", ["CS"], "Copied")), 0, 0);
    const next = pasted(editor, slice);
    expect(next).toBeTruthy();
    if (!next) return;
    editor.view.dispatch(editor.state.tr.replaceSelection(next));
    const found: ProseNode[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "statement") found.push(node);
    });
    expect(found).toHaveLength(2);
    expect(found[0]?.attrs.id).toBe("t");
    expect(found[0]?.textContent).toBe("Body");
    const copy = found[1];
    expect(copy?.attrs.id).not.toBe("t");
    expect(ENTITY_ID_PATTERN.test(String(copy?.attrs.id))).toBe(true);
    expect(copy?.attrs.kind).toBe("lemma");
    expect(copy?.attrs.aliases).toEqual(["CS"]);
    expect(copy?.textContent).toBe("Copied");
    editor.destroy();
  });

  test("a cut statement keeps its id", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const slice = new Slice(Fragment.from(statementNode(editor, "theorem", "moved", ["A"], "Moved")), 0, 0);
    const next = pasted(editor, slice);
    expect(next?.content.firstChild?.attrs.id).toBe("moved");
    if (!next) return;
    editor.view.dispatch(editor.state.tr.replaceSelection(next));
    let id = "";
    editor.state.doc.descendants((node) => {
      if (node.type.name === "statement") id = String(node.attrs.id);
    });
    expect(id).toBe("moved");
    editor.destroy();
  });

  test("a statement whose id is in the notebook index draws a new id", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const couldUndo = editor.can().undo();
    const before = editor.getJSON();
    publishStatementTargets(editor, new Map([["other", targetOf("other", "2")]]));
    expect(editor.can().undo()).toBe(couldUndo);
    expect(editor.getJSON()).toEqual(before);
    expect(readStatementTargets(editor.state).get("other")?.numeral).toBe("2");
    const slice = new Slice(Fragment.from(statementNode(editor, "definition", "other", ["CS"], "Elsewhere")), 0, 0);
    const next = pasted(editor, slice);
    const id = String(next?.content.firstChild?.attrs.id);
    expect(id).not.toBe("other");
    expect(ENTITY_ID_PATTERN.test(id)).toBe(true);
    expect(next?.content.firstChild?.attrs.kind).toBe("definition");
    expect(next?.content.firstChild?.attrs.aliases).toEqual(["CS"]);
    editor.destroy();
  });

  test("a drag that moves a statement keeps its id", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        statement("t", [{ type: "statementName" }, { type: "paragraph", content: [{ type: "text", text: "Body" }] }]),
        { type: "paragraph" },
      ],
    });
    caretIn(editor, "paragraph", 1);
    const node = statementNode(editor, "theorem", "t", ["CS"], "Body");
    const slice = new Slice(Fragment.from(node), 0, 0);
    editor.view.dragging = { slice, move: true };
    try {
      const next = pasted(editor, slice);
      expect(next?.content.firstChild?.attrs.id).toBe("t");
      expect(next?.content.firstChild?.attrs.aliases).toEqual(["CS"]);
    } finally {
      editor.view.dragging = null;
    }
    editor.destroy();
  });

  test("an empty id is kept, and a repeated id in one paste is drawn again", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const empty = new Slice(Fragment.from(statementNode(editor, "theorem", "", [], "Empty")), 0, 0);
    expect(pasted(editor, empty)?.content.firstChild?.attrs.id).toBe("");
    const slice = new Slice(
      Fragment.from([
        statementNode(editor, "theorem", "fresh", [], "One"),
        statementNode(editor, "lemma", "fresh", ["CS"], "Two"),
      ]),
      0,
      0,
    );
    const next = pasted(editor, slice);
    const ids: string[] = [];
    next?.content.forEach((node) => {
      if (node.type.name === "statement") ids.push(String(node.attrs.id));
    });
    expect(ids[0]).toBe("fresh");
    expect(ids[1]).not.toBe("fresh");
    expect(ENTITY_ID_PATTERN.test(ids[1] ?? "")).toBe(true);
    expect(next?.content.lastChild?.attrs.kind).toBe("lemma");
    expect(next?.content.lastChild?.attrs.aliases).toEqual(["CS"]);
    editor.destroy();
  });
});

describe("statement index", () => {
  test("publishes the notebook index and does not record an undo step", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    expect(readStatementTargets(editor.state).size).toBe(0);
    const couldUndo = editor.can().undo();
    const before = editor.getJSON();
    let dispatches = 0;
    const count = () => {
      dispatches += 1;
    };
    editor.on("transaction", count);
    const first = new Map<string, StatementTarget>([
      ["a", targetOf("a", "1")],
      ["b", targetOf("b", "2")],
    ]);
    publishStatementTargets(editor, first);
    expect(dispatches).toBe(1);
    expect([...readStatementTargets(editor.state).keys()]).toEqual(["a", "b"]);
    expect(readStatementTargets(editor.state).get("a")?.numeral).toBe("1");
    publishStatementTargets(editor, new Map(first));
    expect(dispatches).toBe(1);
    const reversed = new Map<string, StatementTarget>([
      ["b", targetOf("b", "2")],
      ["a", targetOf("a", "1")],
    ]);
    publishStatementTargets(editor, reversed);
    expect(dispatches).toBe(2);
    expect([...readStatementTargets(editor.state).keys()]).toEqual(["b", "a"]);
    publishStatementTargets(
      editor,
      new Map<string, StatementTarget>([
        ["b", targetOf("b", "3")],
        ["a", targetOf("a", "1")],
      ]),
    );
    expect(dispatches).toBe(3);
    expect(readStatementTargets(editor.state).get("b")?.numeral).toBe("3");
    editor.off("transaction", count);
    expect(editor.can().undo()).toBe(couldUndo);
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
  });
});
