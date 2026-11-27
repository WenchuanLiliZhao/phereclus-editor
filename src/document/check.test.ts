import { Editor, type JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import type { DocNode } from "./node.ts";
import { storedJSON, tiptapExtensions } from "../engines/tiptap/schema/index.ts";
import { checkDoc, editorSchema } from "./check.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/docs");

function load(name: string): DocNode {
  return JSON.parse(readFileSync(join(root, name), "utf8")) as DocNode;
}

describe("stored documents", () => {
  test("the axiom of choice page matches the editor schema", () => {
    const doc = JSON.parse(
      readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/workspace/fieldN0tebook0aaaaaaa/bJK2mNGbWrHPAYGgzjo6y/body.json"),
        "utf8",
      ),
    ).doc as DocNode;
    expect(checkDoc(doc)).toBeNull();
  });

  test("the styles notebook matches the editor schema", () => {
    const doc = JSON.parse(
      readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/workspace/styleN0tebook0ddddddd/elementsPage0000eeeee/body.json"),
        "utf8",
      ),
    ).doc as DocNode;
    expect(checkDoc(doc)).toBeNull();
  });

  test.each(["basic.json"])("%s matches the editor schema", (name) => {
    const doc = load(name);
    expect(checkDoc(doc)).toBeNull();
    const editor = new Editor({ extensions: tiptapExtensions(), content: doc as JSONContent });
    expect(storedJSON(editor)).toEqual(doc);
    editor.destroy();
  });

  test("a statement inside a block quote is refused", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [
            {
              type: "statement",
              attrs: { kind: "theorem", id: "nested" },
              content: [{ type: "statementName" }, { type: "paragraph" }],
            },
          ],
        },
      ],
    };
    expect(checkDoc(doc)?.message).toBe("A statement is nested.");
  });
});

function statementDoc(body: DocNode[], name: DocNode = { type: "statementName" }): DocNode {
  return {
    type: "doc",
    content: [
      {
        type: "statement",
        attrs: { kind: "theorem", id: "s" },
        content: [name, ...body],
      },
    ],
  };
}

const named: DocNode = {
  type: "statementName",
  content: [
    { type: "text", text: "Cauchy" },
    { type: "inlineMath", attrs: { latex: "a" } },
  ],
};

describe("statement shape", () => {
  test("accepts a statement with a name and a paragraph", () => {
    expect(checkDoc(statementDoc([{ type: "paragraph", content: [{ type: "text", text: "Body" }] }], named))).toBeNull();
    expect(
      checkDoc(statementDoc([{ type: "paragraph" }, { type: "blockMath", attrs: { latex: "x" } }])),
    ).toBeNull();
  });

  test.each([
    ["blockMath", { type: "blockMath", attrs: { latex: "x" } }],
    [
      "bulletList",
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
    ],
    [
      "orderedList",
      {
        type: "orderedList",
        attrs: { start: 1, type: null },
        content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
      },
    ],
    [
      "orderedList label",
      {
        type: "orderedList",
        attrs: { label: "(i)", font: "bold", resume: true, start: 4 },
        content: [
          {
            type: "listItem",
            attrs: { label: "Note." },
            content: [{ type: "paragraph" }],
          },
        ],
      },
    ],
    [
      "taskList",
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: false },
            content: [{ type: "paragraph" }],
          },
        ],
      },
    ],
    [
      "table",
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              {
                type: "tableCell",
                attrs: { colspan: 1, rowspan: 1, colwidth: null, align: null },
                content: [{ type: "paragraph" }],
              },
            ],
          },
        ],
      },
    ],
    ["codeBlock", { type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: "n" }] }],
    ["blockquote", { type: "blockquote", content: [{ type: "paragraph" }] }],
  ] satisfies [string, DocNode][])("accepts %s in a statement body", (_label, block) => {
    expect(checkDoc(statementDoc([block]))).toBeNull();
  });

  test("refuses a heading or a nested statement in the body", () => {
    expect(checkDoc(statementDoc([{ type: "heading", attrs: { level: 2 } }]))).not.toBeNull();
    expect(
      checkDoc(
        statementDoc([
          {
            type: "statement",
            attrs: { kind: "lemma", id: "inner" },
            content: [{ type: "statementName" }, { type: "paragraph" }],
          },
        ]),
      ),
    ).not.toBeNull();
  });

  test("refuses a name that is not text or an inline formula", () => {
    expect(
      checkDoc(
        statementDoc([{ type: "paragraph" }], {
          type: "statementName",
          content: [{ type: "blockMath", attrs: { latex: "x" } }],
        }),
      ),
    ).not.toBeNull();
    expect(
      checkDoc(
        statementDoc([{ type: "paragraph" }], {
          type: "statementName",
          content: [{ type: "mention", attrs: { id: "@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a" } }],
        }),
      ),
    ).not.toBeNull();
  });

  test("refuses a statement whose children are not a name and then a body", () => {
    expect(
      checkDoc({
        type: "doc",
        content: [
          {
            type: "statement",
            attrs: { kind: "theorem", id: "s" },
            content: [{ type: "statementName" }],
          },
        ],
      }),
    ).not.toBeNull();
    expect(
      checkDoc({
        type: "doc",
        content: [
          {
            type: "statement",
            attrs: { kind: "theorem", id: "s" },
            content: [{ type: "paragraph" }, { type: "statementName" }],
          },
        ],
      }),
    ).not.toBeNull();
  });

  test("stores kind, id, and aliases on a statement, and comments default to an empty list", () => {
    const schema = editorSchema();
    expect(Object.keys(schema.nodes.statement.spec.attrs ?? {})).toEqual(["comments", "kind", "id", "aliases"]);
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "definition", id: "s", name: "old" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    };
    expect(checkDoc(doc)).toBeNull();
    expect(Node.fromJSON(schema, doc).child(0).attrs).toEqual({
      comments: [],
      kind: "definition",
      id: "s",
      aliases: [],
    });
  });

  test("a statement reference round-trips in a paragraph and is refused in a name", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "statementRef", attrs: { target: "s", form: "number" } }],
        },
      ],
    };
    expect(checkDoc(doc)).toBeNull();
    const ref = Node.fromJSON(editorSchema(), doc).child(0).child(0);
    expect(ref.type.name).toBe("statementRef");
    expect(ref.attrs).toEqual({ target: "s", form: "number" });
    expect(
      checkDoc(
        statementDoc([{ type: "paragraph" }], {
          type: "statementName",
          content: [{ type: "statementRef", attrs: { target: "s", form: "name" } }],
        }),
      ),
    ).not.toBeNull();
  });

  test("a page reference round-trips in a paragraph and is refused in a name", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "pageRef", attrs: { target: "p", form: "number" } }],
        },
      ],
    };
    expect(checkDoc(doc)).toBeNull();
    const ref = Node.fromJSON(editorSchema(), doc).child(0).child(0);
    expect(ref.type.name).toBe("pageRef");
    expect(ref.attrs).toEqual({ target: "p", form: "number" });
    expect(
      checkDoc(
        statementDoc([{ type: "paragraph" }], {
          type: "statementName",
          content: [{ type: "pageRef", attrs: { target: "p", form: "name" } }],
        }),
      ),
    ).not.toBeNull();
  });

  test("accepts a proof and a qed mark, and refuses a nested environment", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        {
          type: "environment",
          attrs: { kind: "proof" },
          content: [
            { type: "environmentHead", content: [{ type: "text", text: "Sketch." }] },
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Done" },
                { type: "qed", attrs: { kind: "step" } },
              ],
            },
          ],
        },
      ],
    };
    expect(checkDoc(doc)).toBeNull();
    expect(
      checkDoc({
        type: "doc",
        content: [
          {
            type: "blockquote",
            content: [
              {
                type: "environment",
                content: [{ type: "environmentHead" }, { type: "paragraph" }],
              },
            ],
          },
        ],
      })?.message,
    ).toBe("An environment is nested.");
    expect(
      checkDoc({
        type: "doc",
        content: [
          {
            type: "environment",
            content: [
              { type: "environmentHead", content: [{ type: "qed", attrs: { kind: "end" } }] },
              { type: "paragraph" },
            ],
          },
        ],
      }),
    ).not.toBeNull();
  });
});
