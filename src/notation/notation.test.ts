/**
 * The environments and macros stored with a notebook, and the numbers a
 * custom environment receives.
 */

import { describe, expect, test } from "vitest";
import { defaultStatementNumbering, numberStatements } from "../numbering/index.ts";
import { defaultListLabels } from "./lists.ts";
import {
  bindCustomLabels,
  bindFormLabels,
  bindStatementWords,
  defaultStatementWords,
  environmentWord,
  formWord,
  macroPreface,
  parseNotation,
  statementKindSet,
} from "./notation.ts";

describe("parseNotation", () => {
  test("keeps a usable environment and a usable macro, and drops the rest", () => {
    expect(
      parseNotation({
        environments: [
          { id: "proposition", label: " Proposition ", description: "A claim." },
          { id: "theorem", label: "Theorem", description: "A built-in name." },
          { id: "Proposition", label: "Proposition", description: "" },
          { id: "proposition", label: "Later", description: "The first id stands." },
          { id: "remark", label: "  ", description: "A blank name." },
          { label: "Remark", description: "" },
        ],
        macros: [
          { name: "R", definition: "\\mathbb{R}", description: "The reals." },
          { name: "R", definition: "\\mathbb{Q}", description: "The first name stands." },
          { name: "bad name", definition: "", description: "" },
          { name: "1", definition: "", description: "" },
        ],
      }),
    ).toEqual({
      words: defaultStatementWords(),
      environments: [{ id: "proposition", label: "Proposition", description: "A claim.", counter: { relation: "share", with: "theorem" } }],
      forms: [],
      macros: [{ name: "R", arguments: 0, definition: "\\mathbb{R}", description: "The reals." }],
      lists: defaultListLabels(),
    });
    expect(parseNotation({ environments: [] })).toBeNull();
    expect(parseNotation(null)).toBeNull();
    expect(
      parseNotation({
        environments: [],
        macros: [{ name: "qed", definition: "\\blacksquare", description: "Taken." }],
        forms: [
          { id: "remark", label: " Remark ", description: "A note." },
          { id: "proof", label: "Proof", description: "The preset stands apart." },
          { id: "remark", label: "Later", description: "The first id stands." },
        ],
      }),
    ).toEqual({
      words: defaultStatementWords(),
      environments: [],
      forms: [{ id: "remark", label: "Remark", description: "A note." }],
      macros: [],
      lists: defaultListLabels(),
    });
    expect(parseNotation({ environments: [], macros: [] })?.forms).toEqual([]);
  });
});

describe("macroPreface", () => {
  test("uses the stored argument count, and an old macro takes the count from its replacement", () => {
    expect(
      macroPreface([
        { name: "R", arguments: 0, definition: "\\mathbb{R}", description: "" },
        { name: "norm", arguments: 1, definition: "\\lVert #1 \\rVert", description: "" },
        { name: "inner", arguments: 2, definition: "\\langle #1, #2 \\rangle", description: "" },
      ]),
    ).toBe(
      "\\newcommand{\\R}{\\mathbb{R}}\\newcommand{\\norm}[1]{\\lVert #1 \\rVert}\\newcommand{\\inner}[2]{\\langle #1, #2 \\rangle}",
    );
    expect(
      parseNotation({
        environments: [],
        macros: [{ name: "norm", definition: "\\lVert #1 \\rVert", description: "A norm." }],
      }),
    ).toEqual({
      words: defaultStatementWords(),
      environments: [],
      forms: [],
      macros: [{ name: "norm", arguments: 1, definition: "\\lVert #1 \\rVert", description: "A norm." }],
      lists: defaultListLabels(),
    });
  });
});

describe("a custom environment", () => {
  test("shares theorem's register when no counter is stored, and its word is the label", () => {
    const environments = [
      { id: "proposition", label: "Proposition", description: "A claim.", counter: { relation: "share" as const, with: "theorem" } },
    ];
    expect(statementKindSet(environments).has("proposition")).toBe(true);
    expect(statementKindSet(environments).has("theorem")).toBe(true);
    const numbers = numberStatements(
      [
        { id: "p1", kind: "proposition", pageId: "page", chain: ["page"] },
        { id: "t1", kind: "theorem", pageId: "page", chain: ["page"] },
        { id: "p2", kind: "proposition", pageId: "page", chain: ["page"] },
      ],
      [{ id: "page", children: [] }],
      defaultStatementNumbering(),
    );
    expect(numbers.get("p1")?.parts).toEqual([1]);
    expect(numbers.get("t1")?.parts).toEqual([2]);
    expect(numbers.get("p2")?.parts).toEqual([3]);
    expect(environmentWord("proposition")).toBe("");
    bindCustomLabels(environments);
    expect(environmentWord("proposition")).toBe("Proposition");
    expect(environmentWord("theorem")).toBe("Theorem");
    expect(environmentWord("note")).toBe("");
    bindCustomLabels([]);
    bindStatementWords({ ...defaultStatementWords(), theorem: "Satz" });
    expect(environmentWord("theorem")).toBe("Satz");
    bindStatementWords(defaultStatementWords());
    expect(environmentWord("theorem")).toBe("Theorem");
    expect(
      parseNotation({
        environments: [],
        macros: [],
        words: { theorem: " Satz ", definition: " ", lemma: 1 },
      })?.words,
    ).toEqual({ ...defaultStatementWords(), theorem: "Satz" });
    expect(environmentWord("axiom")).toBe("Axiom");
  });

  test("reads an own counter as the caller says, and a book or page counter as stored", () => {
    const stored = {
      environments: [
        { id: "remark", label: "Remark", description: "", counter: { relation: "own" } },
        { id: "claim", label: "Claim", description: "", counter: { relation: "book" } },
      ],
      macros: [],
    };
    expect(parseNotation(stored)?.environments.map((item) => item.counter)).toEqual([
      { relation: "page" },
      { relation: "book" },
    ]);
    expect(parseNotation(stored, "book")?.environments.map((item) => item.counter)).toEqual([
      { relation: "book" },
      { relation: "book" },
    ]);
  });

  test("shares a register with theorem, and counts a sub under it", () => {
    const numbers = numberStatements(
      [
        { id: "t1", kind: "theorem", pageId: "page", chain: ["page"] },
        { id: "p1", kind: "proposition", pageId: "page", chain: ["page"] },
        { id: "c1", kind: "corollary", pageId: "page", chain: ["page"] },
      ],
      [{ id: "page", children: [] }],
      defaultStatementNumbering(),
      undefined,
      [
        { id: "proposition", counter: { relation: "share", with: "theorem" } },
        { id: "corollary", counter: { relation: "sub" } },
      ],
    );
    expect(numbers.get("t1")?.parts).toEqual([1]);
    expect(numbers.get("p1")?.parts).toEqual([2]);
    expect(numbers.get("c1")?.parts).toEqual([2, 1]);
  });
});

describe("an environment", () => {
  test("uses Proof until a notebook form supplies another word", () => {
    expect(formWord("proof")).toBe("Proof");
    expect(formWord("remark")).toBe("");
    bindFormLabels([{ id: "remark", label: "Remark", description: "" }]);
    expect(formWord("remark")).toBe("Remark");
    expect(formWord("proof")).toBe("Proof");
    bindFormLabels([]);
  });
});
