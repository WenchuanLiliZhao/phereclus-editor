/**
 * The statement index of a notebook, and the pages a reference can name.
 * The order of the statements is the order of the book. A page without a body contributes nothing.
 * A statement whose page is not in the tree is not a target.
 * The pages follow the sidebar. A numbered page carries the word of its level and its numeral.
 */

import { describe, expect, test } from "vitest";
import type { DocNode } from "../../src/document/node.ts";
import {
  defaultNumbering,
  withScheme,
  type NumberingScheme,
  type NumberingSettings,
} from "../../src/numbering/index.ts";
import type { PageNode } from "../contract.ts";
import { pageAddress } from "./address.ts";
import { notebookPageTargets, notebookTargets, type PageTarget } from "./targets.ts";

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

/** The reading `pageHead` gives a page: the level and the numeral, or the title when the page has no numeral. */
function fullForm(target: Pick<PageTarget, "title" | "word" | "numeral">): string {
  if (target.numeral === "") return target.title;
  if (target.word === "") return target.numeral;
  return `${target.word} ${target.numeral}`;
}

function numbering(scheme: NumberingScheme, patch: Partial<NumberingSettings> = {}): NumberingSettings {
  return { ...withScheme(defaultNumbering(), scheme), enabled: true, ...patch };
}

function listed(tree: readonly PageNode[], settings: NumberingSettings) {
  return [...notebookPageTargets(tree, settings, "mathematics").values()].map((target) => ({
    id: target.id,
    title: target.title,
    word: target.word,
    numeral: target.numeral,
    head: fullForm(target),
  }));
}

describe("notebookPageTargets", () => {
  test("numbers a book with parts, in the order of the sidebar", () => {
    const tree = [
      page("blank", ""),
      page("front", "Preface"),
      page("part1", "Foundations", [
        page("ch1", "Sets", [
          page("sec", "", [page("deep", "Detail")]),
          page("plain", "Note"),
          page("sec2", "Next"),
        ]),
        page("ch2", "Maps"),
      ]),
      page("part2", "Analysis", [page("ch3", "Limits")]),
      page("app", "Algebra", [page("appsec", "Matrices")]),
      page("back", "Bibliography"),
    ];
    const settings = numbering("parts", {
      mainFrom: "part1",
      appendixFrom: "app",
      backFrom: "back",
      unnumbered: ["plain"],
    });
    expect(listed(tree, settings)).toEqual([
      { id: "blank", title: "Untitled", word: "", numeral: "", head: "Untitled" },
      { id: "front", title: "Preface", word: "", numeral: "", head: "Preface" },
      { id: "part1", title: "Foundations", word: "Part", numeral: "I", head: "Part I" },
      { id: "ch1", title: "Sets", word: "Chapter", numeral: "1", head: "Chapter 1" },
      { id: "sec", title: "Untitled", word: "Section", numeral: "1.1", head: "Section 1.1" },
      { id: "deep", title: "Detail", word: "", numeral: "", head: "Detail" },
      { id: "plain", title: "Note", word: "", numeral: "", head: "Note" },
      { id: "sec2", title: "Next", word: "Section", numeral: "1.2", head: "Section 1.2" },
      { id: "ch2", title: "Maps", word: "Chapter", numeral: "2", head: "Chapter 2" },
      { id: "part2", title: "Analysis", word: "Part", numeral: "II", head: "Part II" },
      { id: "ch3", title: "Limits", word: "Chapter", numeral: "3", head: "Chapter 3" },
      { id: "app", title: "Algebra", word: "Appendix", numeral: "A", head: "Appendix A" },
      { id: "appsec", title: "Matrices", word: "Section", numeral: "A.1", head: "Section A.1" },
      { id: "back", title: "Bibliography", word: "", numeral: "", head: "Bibliography" },
    ]);
  });

  test("numbers a book as chapters and sections", () => {
    const tree = [
      page("ch1", "Curves", [page("sec", "Plane", [page("deep", "Hidden")])]),
      page("ch2", "Surfaces"),
    ];
    expect(listed(tree, numbering("book"))).toEqual([
      { id: "ch1", title: "Curves", word: "Chapter", numeral: "1", head: "Chapter 1" },
      { id: "sec", title: "Plane", word: "Section", numeral: "1.1", head: "Section 1.1" },
      { id: "deep", title: "Hidden", word: "", numeral: "", head: "Hidden" },
      { id: "ch2", title: "Surfaces", word: "Chapter", numeral: "2", head: "Chapter 2" },
    ]);
  });

  test("numbers an article as sections", () => {
    const tree = [page("sec1", "Introduction", [page("deep", "Aside")]), page("sec2", "Proofs")];
    expect(listed(tree, numbering("article"))).toEqual([
      { id: "sec1", title: "Introduction", word: "Section", numeral: "1", head: "Section 1" },
      { id: "deep", title: "Aside", word: "", numeral: "", head: "Aside" },
      { id: "sec2", title: "Proofs", word: "Section", numeral: "2", head: "Section 2" },
    ]);
  });

  test("leaves every page as its title when numbering is off", () => {
    const tree = [page("a", "Alpha", [page("b", "Beta")]), page("c", "")];
    expect(listed(tree, defaultNumbering())).toEqual([
      { id: "a", title: "Alpha", word: "", numeral: "", head: "Alpha" },
      { id: "b", title: "Beta", word: "", numeral: "", head: "Beta" },
      { id: "c", title: "Untitled", word: "", numeral: "", head: "Untitled" },
    ]);
  });
});
