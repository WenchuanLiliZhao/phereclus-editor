/**
 * The number each statement receives, and the reading of a stored statement numbering.
 */

import { describe, expect, test } from "vitest";
import {
  defaultNumbering,
  defaultStatementNumbering,
  numberStatements,
  parseStatementNumbering,
  styleOf,
  withScheme,
  type ExtraStatementCounter,
  type NumberingSettings,
  type NumberNode,
  type StatementNumbering,
  type StatementOccurrence,
} from "./index.ts";

const mathematics = styleOf("mathematics");

/** A preface, a first chapter with two sections, and a second chapter. */
const roots: readonly NumberNode[] = [
  { id: "preface", children: [] },
  {
    id: "ch1",
    children: [
      { id: "s1", children: [] },
      { id: "s2", children: [] },
    ],
  },
  { id: "ch2", children: [] },
];

const chains: Record<string, readonly string[]> = {
  preface: ["preface"],
  ch1: ["ch1"],
  s1: ["ch1", "s1"],
  s2: ["ch1", "s2"],
  ch2: ["ch2"],
};

/** Main matter begins at the first chapter, so the preface has no number, s2 reads 1.2, and ch2 reads 2. */
function numbered(patch: Partial<NumberingSettings> = {}): NumberingSettings {
  return { ...defaultNumbering(), enabled: true, mainFrom: "ch1", ...patch };
}

function occurrence(id: string, kind: string, pageId: string): StatementOccurrence {
  return { id, kind, pageId, chain: chains[pageId] ?? [pageId] };
}

function settings(patch: Partial<StatementNumbering> = {}): StatementNumbering {
  return { ...defaultStatementNumbering(), ...patch };
}

function spell(
  occurrences: readonly StatementOccurrence[],
  statements: StatementNumbering,
  numbering?: NumberingSettings,
  extras: readonly ExtraStatementCounter[] = [],
): string[] {
  const numbers = numberStatements(occurrences, roots, statements, numbering, extras);
  return occurrences.map((item) => {
    const number = numbers.get(item.id);
    if (number === undefined) throw new Error(`The map has no entry for ${item.id}.`);
    return `${mathematics.statementLabel(number.kind)} ${mathematics.formatStatementNumber(number)}`;
  });
}

describe("numberStatements", () => {
  test("by default theorem begins with the page number, definition and lemma share it, and axiom runs through the book", () => {
    const occurrences = [
      occurrence("t", "theorem", "s2"),
      occurrence("l", "lemma", "s2"),
      occurrence("d", "definition", "s2"),
      occurrence("a", "axiom", "s2"),
      occurrence("t2", "theorem", "ch2"),
      occurrence("a2", "axiom", "ch2"),
    ];
    expect(spell(occurrences, defaultStatementNumbering(), numbered())).toEqual([
      "Theorem 1.2.1",
      "Lemma 1.2.2",
      "Definition 1.2.3",
      "Axiom 1",
      "Theorem 2.0.1",
      "Axiom 2",
    ]);
  });

  test("a page without a number gives no prefix, and one register runs through every such page", () => {
    const occurrences = [
      occurrence("p1", "theorem", "preface"),
      occurrence("t1", "theorem", "s1"),
      occurrence("t2", "theorem", "s1"),
      occurrence("t3", "theorem", "s2"),
      occurrence("t4", "theorem", "ch2"),
    ];
    expect(spell(occurrences, defaultStatementNumbering(), numbered({ unnumbered: ["ch2"] }))).toEqual([
      "Theorem 1",
      "Theorem 1.1.1",
      "Theorem 1.1.2",
      "Theorem 1.2.1",
      "Theorem 2",
    ]);
    expect(spell(occurrences, defaultStatementNumbering())).toEqual([
      "Theorem 1",
      "Theorem 2",
      "Theorem 3",
      "Theorem 4",
      "Theorem 5",
    ]);
    expect(spell(occurrences, defaultStatementNumbering(), { ...numbered(), enabled: false })).toEqual([
      "Theorem 1",
      "Theorem 2",
      "Theorem 3",
      "Theorem 4",
      "Theorem 5",
    ]);
  });

  test("a statement through the book ignores the page numbers", () => {
    const occurrences = [
      occurrence("t1", "theorem", "s1"),
      occurrence("t2", "theorem", "s2"),
      occurrence("t3", "theorem", "ch2"),
    ];
    expect(spell(occurrences, settings({ theorem: { relation: "book" } }), numbered())).toEqual([
      "Theorem 1",
      "Theorem 2",
      "Theorem 3",
    ]);
  });

  test("a share takes the register of the statement it follows, and that statement's prefix", () => {
    const statements = settings({
      definition: { relation: "share", with: "theorem" },
      lemma: { relation: "share", with: "axiom" },
    });
    const occurrences = [
      occurrence("t", "theorem", "s1"),
      occurrence("d", "definition", "s1"),
      occurrence("a", "axiom", "s1"),
      occurrence("l", "lemma", "s1"),
    ];
    expect(spell(occurrences, statements, numbered())).toEqual([
      "Theorem 1.1.1",
      "Definition 1.1.2",
      "Axiom 1",
      "Lemma 2",
    ]);
  });

  test("a sub continues a statement numbered within a page, and not one numbered through the book", () => {
    const statements = settings({ lemma: { relation: "sub" } });
    const occurrences = [
      occurrence("t1", "theorem", "s2"),
      occurrence("a1", "axiom", "s2"),
      occurrence("l1", "lemma", "s2"),
      occurrence("l2", "lemma", "s2"),
      occurrence("t2", "theorem", "s2"),
      occurrence("l3", "lemma", "s2"),
      occurrence("l4", "lemma", "ch2"),
    ];
    expect(spell(occurrences, statements, numbered())).toEqual([
      "Theorem 1.2.1",
      "Axiom 1",
      "Lemma 1.2.0.1",
      "Lemma 1.2.0.2",
      "Theorem 1.2.2",
      "Lemma 1.2.2.1",
      "Lemma 1.2.2.2",
    ]);
  });

  test("a level the page has not opened is zero, in a book, a book with parts, and an article", () => {
    const roman = numbered({
      main: [
        { format: "Roman", shownBelow: true, restarts: false },
        { format: "arabic", shownBelow: true, restarts: true },
      ],
    });
    expect(
      spell(
        [occurrence("t", "theorem", "ch1"), occurrence("t2", "theorem", "ch1"), occurrence("a", "axiom", "s1"), occurrence("n", "note", "s1")],
        defaultStatementNumbering(),
        roman,
      ),
    ).toEqual(["Theorem I.0.1", "Theorem I.0.2", "Axiom 1", "Note I.1.0.1"]);

    const partsTree: readonly NumberNode[] = [
      { id: "P1", children: [{ id: "C1", children: [{ id: "S1", children: [] }] }] },
      { id: "P2", children: [] },
    ];
    const partsChains: Record<string, readonly string[]> = {
      P1: ["P1"],
      C1: ["P1", "C1"],
      S1: ["P1", "C1", "S1"],
      P2: ["P2"],
    };
    const parts = { ...withScheme(defaultNumbering(), "parts"), enabled: true, mainFrom: "P1" };
    const partsItems = [
      { id: "on-part", kind: "theorem", pageId: "P1" },
      { id: "on-chapter", kind: "theorem", pageId: "C1" },
      { id: "on-section", kind: "theorem", pageId: "S1" },
      { id: "axiom", kind: "axiom", pageId: "S1" },
      { id: "note", kind: "note", pageId: "S1" },
    ];
    const partsNumbers = numberStatements(
      partsItems.map((item) => ({ ...item, chain: partsChains[item.pageId] ?? [item.pageId] })),
      partsTree,
      defaultStatementNumbering(),
      parts,
    );
    expect(partsItems.map((item) => mathematics.formatStatementNumber(partsNumbers.get(item.id) ?? { kind: item.kind, parts: [] }))).toEqual([
      "I.0.0.1",
      "1.0.1",
      "1.1.1",
      "1",
      "1.1.0.1",
    ]);

    const articleTree: readonly NumberNode[] = [
      { id: "S1", children: [{ id: "D1", children: [] }] },
      { id: "S2", children: [] },
    ];
    const article = { ...withScheme(defaultNumbering(), "article"), enabled: true, mainFrom: "S1" };
    const articleItems = [
      { id: "section", kind: "theorem", pageId: "S1" },
      { id: "deeper", kind: "theorem", pageId: "D1" },
      { id: "axiom", kind: "axiom", pageId: "S2" },
      { id: "note", kind: "note", pageId: "S2" },
    ];
    const articleChains: Record<string, readonly string[]> = { S1: ["S1"], D1: ["S1", "D1"], S2: ["S2"] };
    const articleNumbers = numberStatements(
      articleItems.map((item) => ({ ...item, chain: articleChains[item.pageId] ?? [item.pageId] })),
      articleTree,
      defaultStatementNumbering(),
      article,
    );
    expect(articleItems.map((item) => mathematics.formatStatementNumber(articleNumbers.get(item.id) ?? { kind: item.kind, parts: [] }))).toEqual([
      "1.1",
      "1.2",
      "1",
      "2.0.1",
    ]);
  });

  test("a sub before any other statement has the page number and 0 as its parent", () => {
    const statements = settings({ lemma: { relation: "sub" } });
    const occurrences = [occurrence("l1", "lemma", "s2"), occurrence("l2", "lemma", "s2")];
    expect(spell(occurrences, statements, numbered())).toEqual(["Lemma 1.2.0.1", "Lemma 1.2.0.2"]);
    expect(spell(occurrences, statements)).toEqual(["Lemma 0.1", "Lemma 0.2"]);
  });

  test("the numerals and the join of the page carry into the statement and its subs", () => {
    const numbering = numbered({
      join: "-",
      main: [
        { format: "Roman", shownBelow: true, restarts: false },
        { format: "arabic", shownBelow: true, restarts: true },
      ],
    });
    const statements = settings({ lemma: { relation: "sub" } });
    const occurrences = [occurrence("t", "theorem", "s2"), occurrence("l", "lemma", "s2")];
    expect(spell(occurrences, statements, numbering)).toEqual(["Theorem I-2-1", "Lemma I-2-1-1"]);
  });

  test("a statement this folder adds shares theorem's register unless it stores another counter", () => {
    const occurrences = [
      occurrence("t", "theorem", "s1"),
      occurrence("p", "proposition", "s1"),
      occurrence("r", "aside", "s1"),
    ];
    const numbers = numberStatements(occurrences, roots, defaultStatementNumbering(), numbered(), [
      { id: "aside", counter: { relation: "book" } },
    ]);
    expect(occurrences.map((item) => numbers.get(item.id)?.parts)).toEqual([[1, 1, 1], [1, 1, 2], [1]]);
  });

  test("keeps the later number when an id is repeated", () => {
    const occurrences = [occurrence("same", "theorem", "s1"), occurrence("same", "theorem", "s1")];
    expect(numberStatements(occurrences, roots, defaultStatementNumbering()).get("same")?.parts).toEqual([2]);
  });

  test("a deep page keeps the nearest numbered ancestor, and an unnumbered page shares the front matter", () => {
    const tree: readonly NumberNode[] = [
      { id: "F", children: [] },
      {
        id: "C1",
        children: [
          {
            id: "S1",
            children: [{ id: "D1", children: [{ id: "E1", children: [] }] }],
          },
          { id: "S2", children: [{ id: "U", children: [] }] },
        ],
      },
      { id: "C2", children: [{ id: "S3", children: [] }] },
    ];
    const chain: Record<string, readonly string[]> = {
      F: ["F"],
      C1: ["C1"],
      S1: ["C1", "S1"],
      D1: ["C1", "S1", "D1"],
      E1: ["C1", "S1", "D1", "E1"],
      S2: ["C1", "S2"],
      U: ["C1", "S2", "U"],
      C2: ["C2"],
      S3: ["C2", "S3"],
    };
    const occurrences: StatementOccurrence[] = [
      { id: "t-s1", kind: "theorem", pageId: "S1", chain: chain.S1 ?? [] },
      { id: "t-d1", kind: "theorem", pageId: "D1", chain: chain.D1 ?? [] },
      { id: "e-d1", kind: "example", pageId: "D1", chain: chain.D1 ?? [] },
      { id: "t-e1", kind: "theorem", pageId: "E1", chain: chain.E1 ?? [] },
      { id: "t-s2", kind: "theorem", pageId: "S2", chain: chain.S2 ?? [] },
      { id: "t-u", kind: "theorem", pageId: "U", chain: chain.U ?? [] },
      { id: "t-f", kind: "theorem", pageId: "F", chain: chain.F ?? [] },
    ];
    const numbering = { ...defaultNumbering(), enabled: true, mainFrom: "C1", unnumbered: ["U"] };
    const numbers = numberStatements(occurrences, tree, defaultStatementNumbering(), numbering);
    expect(
      occurrences.map((item) => {
        const number = numbers.get(item.id);
        if (number === undefined) throw new Error(`The map has no entry for ${item.id}.`);
        return mathematics.formatStatementNumber(number);
      }),
    ).toEqual(["1.1.1", "1.1.2", "1.1.2.1", "1.1.3", "1.2.1", "1", "2"]);
  });

  test("a sub on a page deeper than the numbered levels takes the ancestor's prefix", () => {
    const tree: readonly NumberNode[] = [
      { id: "C1", children: [{ id: "S1", children: [{ id: "D1", children: [] }] }] },
    ];
    const occurrences = [{ id: "e", kind: "example", pageId: "D1", chain: ["C1", "S1", "D1"] }];
    const numbers = numberStatements(
      occurrences,
      tree,
      defaultStatementNumbering(),
      { ...defaultNumbering(), enabled: true, mainFrom: "C1" },
    );
    const number = numbers.get("e");
    if (number === undefined) throw new Error("The map has no entry for e.");
    expect(mathematics.formatStatementNumber(number)).toBe("1.1.0.1");
  });

  test("an unnumbered ancestor selects the shared register even when a higher page is numbered", () => {
    const tree: readonly NumberNode[] = [
      {
        id: "C1",
        children: [
          { id: "S1", children: [{ id: "D1", children: [] }] },
          { id: "S2", children: [] },
        ],
      },
    ];
    const occurrences = [
      { id: "deep", kind: "theorem", pageId: "D1", chain: ["C1", "S1", "D1"] },
      { id: "section", kind: "theorem", pageId: "S2", chain: ["C1", "S2"] },
    ];
    const numbers = numberStatements(
      occurrences,
      tree,
      defaultStatementNumbering(),
      { ...defaultNumbering(), enabled: true, mainFrom: "C1", unnumbered: ["S1"] },
    );
    const deep = numbers.get("deep");
    const section = numbers.get("section");
    if (deep === undefined || section === undefined) throw new Error("The map is missing a statement.");
    expect(mathematics.formatStatementNumber(deep)).toBe("1");
    expect(mathematics.formatStatementNumber(section)).toBe("1.1.1");
  });
});

describe("parseStatementNumbering", () => {
  test("reads the default and returns a fresh object", () => {
    const input = {
      theorem: { relation: "page" },
      definition: { relation: "share", with: "theorem" },
      lemma: { relation: "share", with: "theorem" },
      axiom: { relation: "book" },
      comment: "ignored",
    };
    const parsed = parseStatementNumbering(input);
    expect(parsed).toEqual(defaultStatementNumbering());
    expect(parsed?.theorem).not.toBe(input.theorem);
    expect(defaultStatementNumbering()).not.toBe(defaultStatementNumbering());
  });

  test("reads a missing axiom as the default axiom", () => {
    expect(
      parseStatementNumbering({
        theorem: { relation: "page" },
        definition: { relation: "page" },
        lemma: { relation: "page" },
      }),
    ).toMatchObject({
      axiom: { relation: "book" },
      corollary: { relation: "share", with: "theorem" },
      example: { relation: "sub" },
      solution: { relation: "book" },
    });
  });

  test("reads an own counter of an older file by the within it stored", () => {
    const old = {
      theorem: { relation: "own" },
      definition: { relation: "share", with: "theorem" },
      lemma: { relation: "own" },
    };
    expect(parseStatementNumbering({ within: null, ...old })).toEqual(
      settings({ theorem: { relation: "book" }, lemma: { relation: "book" } }),
    );
    expect(parseStatementNumbering({ within: 1, ...old })).toEqual(
      settings({ theorem: { relation: "page" }, lemma: { relation: "page" } }),
    );
    expect(parseStatementNumbering(old)).toEqual(settings({ theorem: { relation: "page" }, lemma: { relation: "page" } }));
  });

  test("ignores the kind a sub once named", () => {
    expect(
      parseStatementNumbering({
        theorem: { relation: "page" },
        definition: { relation: "own" },
        lemma: { relation: "sub", of: "theorem" },
      })?.lemma,
    ).toEqual({ relation: "sub" });
  });

  test("keeps a share of a sub", () => {
    const value = settings({ definition: { relation: "sub" }, lemma: { relation: "share", with: "definition" } });
    expect(parseStatementNumbering(value)).toEqual(value);
  });

  test("rejects a missing preset, a share cycle, and a counter that names the wrong sibling", () => {
    expect(parseStatementNumbering(null)).toBeNull();
    expect(parseStatementNumbering({})).toBeNull();
    expect(parseStatementNumbering({ theorem: { relation: "page" }, definition: { relation: "page" } })).toBeNull();
    expect(
      parseStatementNumbering(
        settings({ theorem: { relation: "share", with: "lemma" }, lemma: { relation: "share", with: "theorem" } }),
      ),
    ).toBeNull();
    expect(parseStatementNumbering(settings({ theorem: { relation: "share", with: "theorem" } }))).toBeNull();
    expect(parseStatementNumbering(settings({ theorem: { relation: "book", with: "lemma" } as never }))).toBeNull();
    expect(parseStatementNumbering(settings({ lemma: { relation: "sub", with: "theorem" } as never }))).toBeNull();
    expect(parseStatementNumbering(settings({ axiom: { relation: "chapter" } as never }))).toBeNull();
  });
});
