/**
 * The environments and macros stored with a notebook, and the numbers a
 * custom environment receives.
 */

import { describe, expect, test } from "vitest";
import { defaultStatementNumbering, numberStatements } from "../numbering/index.ts";
import {
  bindCustomLabels,
  bindFormLabels,
  bindStatementWords,
  defaultNotation,
  defaultStatementWords,
  formatNotation,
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
          { id: "claim", label: " Proposition ", description: "A claim." },
          { id: "theorem", label: "Theorem", description: "A built-in name." },
          { id: "Proposition", label: "Proposition", description: "" },
          { id: "claim", label: "Later", description: "The first id stands." },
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
      ...defaultNotation(),
      environments: [{ id: "claim", label: "Proposition", description: "A claim.", counter: { relation: "share", with: "theorem" }, body: "normal" }],
      macros: [{ name: "R", arguments: 0, definition: "\\mathbb{R}", description: "The reals." }],
    });
    expect(parseNotation({ environments: [] })).toBeNull();
    expect(parseNotation(null)).toBeNull();
    expect(
      parseNotation({
        environments: [],
        macros: [{ name: "qed", definition: "\\blacksquare", description: "Taken." }],
        forms: [
          { id: "aside", label: " Remark ", description: "A note." },
          { id: "proof", label: "Proof", description: "The preset stands apart." },
          { id: "paragraph", label: "Paragraph", description: "The other preset stands apart." },
          { id: "aside", label: "Later", description: "The first id stands." },
        ],
      }),
    ).toEqual({
      ...defaultNotation(),
      macros: [{ name: "qed", arguments: 0, definition: "\\blacksquare", description: "Taken." }],
      forms: [{ id: "aside", label: "Remark", description: "A note.", titleItalic: true, titleBold: false, body: "normal" }],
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
      ...defaultNotation(),
      macros: [{ name: "norm", arguments: 1, definition: "\\lVert #1 \\rVert", description: "A norm." }],
    });
  });
});

describe("reference ink", () => {
  test("a missing ink is blue, and blue is not written", () => {
    expect(parseNotation({ environments: [], macros: [] })?.reference).toBe("blue");
    expect(parseNotation({ environments: [], macros: [], reference: "purple" })?.reference).toBe("purple");
    expect(parseNotation({ environments: [], macros: [], reference: "inherit" })?.reference).toBe("inherit");
    expect(parseNotation({ environments: [], macros: [], reference: "ink" })?.reference).toBe("blue");
    const plain = formatNotation(defaultNotation());
    const green = formatNotation({ ...defaultNotation(), reference: "green" });
    const inherited = formatNotation({ ...defaultNotation(), reference: "inherit" });
    expect("reference" in plain).toBe(false);
    expect("reference" in green && green.reference).toBe("green");
    expect("reference" in inherited && inherited.reference).toBe("inherit");
  });
});

describe("a custom environment", () => {
  test("shares theorem's register when no counter is stored, and its word is the label", () => {
    const environments = [
      { id: "claim", label: "Proposition", description: "A claim.", counter: { relation: "share" as const, with: "theorem" }, body: "normal" as const },
    ];
    expect(statementKindSet(environments).has("claim")).toBe(true);
    expect(statementKindSet(environments).has("theorem")).toBe(true);
    const numbers = numberStatements(
      [
        { id: "p1", kind: "claim", pageId: "page", chain: ["page"] },
        { id: "t1", kind: "theorem", pageId: "page", chain: ["page"] },
        { id: "p2", kind: "claim", pageId: "page", chain: ["page"] },
      ],
      [{ id: "page", children: [] }],
      defaultStatementNumbering(),
    );
    expect(numbers.get("p1")?.parts).toEqual([1]);
    expect(numbers.get("t1")?.parts).toEqual([2]);
    expect(numbers.get("p2")?.parts).toEqual([3]);
    expect(environmentWord("claim")).toBe("");
    bindCustomLabels(environments);
    expect(environmentWord("claim")).toBe("Proposition");
    expect(environmentWord("theorem")).toBe("Theorem");
    expect(environmentWord("conjecture")).toBe("");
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
        { id: "aside", label: "Remark", description: "", counter: { relation: "own" } },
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
        { id: "p1", kind: "claim", pageId: "page", chain: ["page"] },
        { id: "c1", kind: "aside", pageId: "page", chain: ["page"] },
      ],
      [{ id: "page", children: [] }],
      defaultStatementNumbering(),
      undefined,
      [
        { id: "claim", counter: { relation: "share", with: "theorem" } },
        { id: "aside", counter: { relation: "sub" } },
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
    expect(formWord("paragraph")).toBe("Paragraph");
    expect(formWord("aside")).toBe("");
    bindFormLabels([{ id: "aside", label: "Remark", description: "", titleItalic: true, titleBold: false, body: "normal" }]);
    expect(formWord("aside")).toBe("Remark");
    expect(formWord("proof")).toBe("Proof");
    bindFormLabels([]);
  });
});
