/**
 * The statement index of a notebook.
 * The order is the order of the book. A page without a body contributes nothing.
 * A statement whose page is not in the tree is not a target.
 */

import { describe, expect, test } from "vitest";
import type { DocNode } from "../../src/document/node.ts";
import type { PageNode } from "../contract.ts";
import { pageAddress } from "./address.ts";
import { notebookTargets } from "./targets.ts";

const notebookId = "nb";

function page(id: string, title: string, children: readonly PageNode[] = []): PageNode {
  return { id, title, children };
}

function doc(content: readonly DocNode[]): DocNode {
  return { type: "doc", content };
}

function statement(id: string, name: string, aliases?: readonly string[]): DocNode {
  const attrs: Record<string, unknown> = { kind: "theorem", id };
  if (aliases !== undefined) attrs.aliases = [...aliases];
  return {
    type: "statement",
    attrs,
    content: [
      { type: "statementName", content: [{ type: "text", text: name }] },
      { type: "paragraph" },
    ],
  };
}

function bodies(entries: Readonly<Record<string, DocNode>>): Map<string, DocNode> {
  const map = new Map<string, DocNode>();
  for (const [pageId, body] of Object.entries(entries)) map.set(pageAddress(notebookId, pageId), body);
  return map;
}

describe("notebookTargets", () => {
  test("lists the statements in the order of the book", () => {
    const tree = [page("root", "Root", [page("child", "Child")]), page("next", "Next")];
    const docs = bodies({
      root: doc([statement("a", "Alpha")]),
      child: doc([statement("b", "Beta")]),
      next: doc([statement("c", "Gamma")]),
    });
    expect([...notebookTargets(notebookId, tree, docs, new Map()).keys()]).toEqual(["a", "b", "c"]);
  });

  test("skips a page that has no body and still reads its child", () => {
    const tree = [page("gap", "Gap", [page("child", "Child")])];
    const docs = bodies({ child: doc([statement("b", "Beta")]) });
    docs.set("gap", doc([statement("nope", "Skipped")]));
    const targets = notebookTargets(notebookId, tree, docs, new Map());
    expect([...targets.keys()]).toEqual(["b"]);
  });

  test("reads a numeral from the numbers map", () => {
    const tree = [page("page", "Page")];
    const docs = bodies({ page: doc([statement("a", "Alpha"), statement("b", "Beta")]) });
    const numbers = new Map([["a", "1.2"]]);
    const targets = notebookTargets(notebookId, tree, docs, numbers);
    expect(targets.get("a")?.numeral).toBe("1.2");
    expect(targets.get("b")?.numeral).toBe("");
  });

  test("copies the title of the page and the name of the statement", () => {
    const tree = [page("page", "Curves")];
    const docs = bodies({
      page: doc([
        {
          type: "statement",
          attrs: { kind: "theorem", id: "a", aliases: ["Cauchy"] },
          content: [
            { type: "statementName", content: [{ type: "text", text: "Mean value" }] },
            { type: "paragraph" },
          ],
        },
      ]),
    });
    expect(notebookTargets(notebookId, tree, docs, new Map()).get("a")).toEqual({
      id: "a",
      kind: "theorem",
      numeral: "",
      name: [{ text: "Mean value" }],
      nameText: "Mean value",
      aliases: ["Cauchy"],
      pageId: "page",
      pageTitle: "Curves",
    });
  });

  test("indexes a statement that still stores its name as an attribute", () => {
    const tree = [page("page", "Page")];
    const docs = bodies({
      page: doc([
        {
          type: "statement",
          attrs: { kind: "lemma", id: "old", name: "Cauchy" },
          content: [{ type: "paragraph", content: [{ type: "text", text: "The body." }] }],
        },
      ]),
    });
    expect(notebookTargets(notebookId, tree, docs, new Map()).get("old")).toEqual({
      id: "old",
      kind: "lemma",
      numeral: "",
      name: [{ text: "Cauchy" }],
      nameText: "Cauchy",
      aliases: [],
      pageId: "page",
      pageTitle: "Page",
    });
  });

  test("keeps the later statement when an id is repeated", () => {
    const tree = [page("first", "First"), page("second", "Second")];
    const docs = bodies({
      first: doc([statement("a", "Early"), statement("b", "Beta")]),
      second: doc([statement("a", "Late")]),
    });
    const numbers = new Map([
      ["a", "2"],
      ["b", "1"],
    ]);
    const targets = notebookTargets(notebookId, tree, docs, numbers);
    expect([...targets.keys()]).toEqual(["b", "a"]);
    expect(targets.get("a")).toEqual({
      id: "a",
      kind: "theorem",
      numeral: "2",
      name: [{ text: "Late" }],
      nameText: "Late",
      aliases: [],
      pageId: "second",
      pageTitle: "Second",
    });
  });

  test("omits a statement whose page is not in the tree", () => {
    const tree = [page("kept", "Kept")];
    const docs = bodies({
      kept: doc([statement("a", "Alpha")]),
      trashed: doc([statement("gone", "Gone")]),
    });
    const targets = notebookTargets(notebookId, tree, docs, new Map());
    expect([...targets.keys()]).toEqual(["a"]);
    expect(targets.has("gone")).toBe(false);
  });
});
