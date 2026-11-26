/**
 * The numbers of a page tree, the reading of a stored numbering, and the
 * spelling the mathematics style gives a number.
 */

import { describe, expect, test } from "vitest";
import {
  appendixLevels,
  defaultLevelRule,
  defaultNumbering,
  numberTree,
  parseNumbering,
  schemeLevels,
  styleOf,
  withScheme,
  type LevelRule,
  type NumberingScheme,
  type NumberingSettings,
  type NumberNode,
  type PageNumber,
} from "./index.ts";
import { appendixRules, bookMainRules, bookWithPartsMainRules } from "./settings.ts";

const mathematics = styleOf("mathematics");

/** Preface, two parts, an appendix, and a bibliography. The note is unnumbered. */
const book: readonly NumberNode[] = [
  { id: "preface", children: [] },
  {
    id: "curves",
    children: [
      {
        id: "plane",
        children: [
          { id: "arc", children: [] },
          { id: "curvature", children: [] },
        ],
      },
      { id: "note", children: [{ id: "aside", children: [] }] },
      { id: "space", children: [{ id: "torsion", children: [] }] },
    ],
  },
  {
    id: "surfaces",
    children: [
      {
        id: "first",
        children: [
          { id: "lengths", children: [] },
          { id: "area", children: [] },
        ],
      },
      { id: "gaussian", children: [] },
    ],
  },
  { id: "linear", children: [{ id: "bilinear", children: [] }] },
  { id: "bibliography", children: [] },
];

const partRules = bookWithPartsMainRules;

const letteredAppendix = appendixRules;

function idsOf(nodes: readonly NumberNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    ids.push(node.id);
    ids.push(...idsOf(node.children));
  }
  return ids;
}

function numbering(patch: Partial<NumberingSettings> = {}): NumberingSettings {
  return { ...defaultNumbering(), enabled: true, ...patch };
}

function bookWithParts(patch: Partial<NumberingSettings> = {}): NumberingSettings {
  return numbering({
    mainFrom: "curves",
    appendixFrom: "linear",
    backFrom: "bibliography",
    join: ".",
    main: partRules.map((rule) => ({ ...rule })),
    appendix: letteredAppendix.map((rule) => ({ ...rule })),
    unnumbered: ["note"],
    ...patch,
  });
}

/**
 * The printed form of every page.
 * The map from the walk is required to hold each id in the tree.
 */
function spelled(roots: readonly NumberNode[], settings: NumberingSettings): Record<string, string | null> {
  return spellMap(roots, settings, numberTree(roots, settings));
}

function spellMap(
  roots: readonly NumberNode[],
  settings: NumberingSettings,
  numbers: ReadonlyMap<string, PageNumber | null>,
): Record<string, string | null> {
  const ids = idsOf(roots);
  expect([...numbers.keys()].sort()).toEqual([...ids].sort());
  const out: Record<string, string | null> = {};
  for (const id of ids) {
    const number = numbers.get(id);
    if (number === undefined) throw new Error(`The map has no entry for ${id}.`);
    out[id] = number === null ? null : mathematics.formatNumber(number, settings.join);
  }
  return out;
}

function cloneSettings(settings: NumberingSettings): NumberingSettings {
  return {
    enabled: settings.enabled,
    scheme: settings.scheme,
    mainFrom: settings.mainFrom,
    appendixFrom: settings.appendixFrom,
    backFrom: settings.backFrom,
    join: settings.join,
    main: settings.main.map((rule) => ({ ...rule })),
    appendix: settings.appendix.map((rule) => ({ ...rule })),
    unnumbered: [...settings.unnumbered],
  };
}

function rulesOf(scheme: NumberingScheme, range: "main" | "appendix"): LevelRule[] {
  const names = range === "main" ? schemeLevels[scheme] : appendixLevels[scheme];
  return names.map((name) => defaultLevelRule(scheme, range, name));
}

function stored(patch: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    enabled: true,
    mainFrom: "curves",
    appendixFrom: "linear",
    backFrom: "bibliography",
    join: ".",
    main: partRules.map((rule) => ({ ...rule })),
    appendix: letteredAppendix.map((rule) => ({ ...rule })),
    unnumbered: ["plane", "note", "plane", "arc", "note"],
    ...patch,
  };
}

describe("numberTree", () => {
  test("numbers a book whose parts are shown", () => {
    const settings = bookWithParts();
    const numbers = numberTree(book, settings);
    expect(spellMap(book, settings, numbers)).toEqual({
      preface: null,
      curves: "I",
      plane: "I.1",
      arc: "I.1.1",
      curvature: "I.1.2",
      note: null,
      aside: null,
      space: "I.2",
      torsion: "I.2.1",
      surfaces: "II",
      first: "II.1",
      lengths: "II.1.1",
      area: "II.1.2",
      gaussian: "II.2",
      linear: "A",
      bilinear: "A.1",
      bibliography: null,
    });
    expect(numbers.get("curves")?.range).toBe("main");
    expect(numbers.get("surfaces")?.range).toBe("main");
    expect(numbers.get("linear")?.range).toBe("appendix");
  });

  test("keeps chapter numbers running when a part is hidden below itself", () => {
    const settings = bookWithParts({
      main: [
        { format: "Roman", shownBelow: false, restarts: false },
        { format: "arabic", shownBelow: true, restarts: false },
        { format: "arabic", shownBelow: true, restarts: true },
      ],
    });
    expect(spelled(book, settings)).toEqual({
      preface: null,
      curves: "I",
      plane: "1",
      arc: "1.1",
      curvature: "1.2",
      note: null,
      aside: null,
      space: "2",
      torsion: "2.1",
      surfaces: "II",
      first: "3",
      lengths: "3.1",
      area: "3.2",
      gaussian: "4",
      linear: "A",
      bilinear: "A.1",
      bibliography: null,
    });
  });

  test("numbers a chapter and a section, and leaves a page past the rules blank", () => {
    const roots: readonly NumberNode[] = [
      {
        id: "chapter",
        children: [
          {
            id: "section",
            children: [{ id: "detail", children: [] }],
          },
        ],
      },
      { id: "following", children: [] },
    ];
    expect(spelled(roots, numbering())).toEqual({
      chapter: "1",
      section: "1.1",
      detail: null,
      following: "2",
    });
  });

  test("gives the next sibling the number an unnumbered page did not take", () => {
    const roots: readonly NumberNode[] = [
      {
        id: "chapter",
        children: [
          { id: "first", children: [] },
          { id: "middle", children: [{ id: "inside", children: [] }] },
          { id: "third", children: [] },
        ],
      },
    ];
    const settings = numbering({ unnumbered: ["middle"] });
    const numbers = numberTree(roots, settings);
    expect(spellMap(roots, settings, numbers)).toEqual({
      chapter: "1",
      first: "1.1",
      middle: null,
      inside: null,
      third: "1.2",
    });
    expect(numbers.get("third")?.parts.map((part) => part.value)).toEqual([1, 2]);
  });

  test("letters two appendices after the main matter", () => {
    const roots: readonly NumberNode[] = [
      { id: "chapter", children: [] },
      { id: "first", children: [{ id: "section", children: [] }] },
      { id: "second", children: [] },
    ];
    const settings = numbering({ appendixFrom: "first" });
    const numbers = numberTree(roots, settings);
    expect(spellMap(roots, settings, numbers)).toEqual({
      chapter: "1",
      first: "A",
      section: "A.1",
      second: "B",
    });
    expect(numbers.get("chapter")?.range).toBe("main");
    expect(numbers.get("first")?.range).toBe("appendix");
    expect(numbers.get("second")?.range).toBe("appendix");
  });

  test("starts at the first root when mainFrom is not a root", () => {
    const roots: readonly NumberNode[] = [
      { id: "preface", children: [] },
      { id: "chapter", children: [{ id: "section", children: [] }] },
    ];
    expect(spelled(roots, numbering({ mainFrom: "section" }))).toEqual({
      preface: "1",
      chapter: "2",
      section: "2.1",
    });
  });

  test("ignores an appendix boundary that is not strictly after the main matter", () => {
    const before: readonly NumberNode[] = [
      { id: "front", children: [] },
      { id: "body", children: [] },
      { id: "tail", children: [] },
    ];
    expect(
      spelled(before, numbering({ mainFrom: "body", appendixFrom: "front" })),
    ).toEqual({
      front: null,
      body: "1",
      tail: "2",
    });

    const same: readonly NumberNode[] = [
      { id: "body", children: [] },
      { id: "tail", children: [] },
    ];
    expect(
      spelled(same, numbering({ mainFrom: "body", appendixFrom: "body" })),
    ).toEqual({
      body: "1",
      tail: "2",
    });
  });

  test("ignores a back boundary that does not follow the numbered matter", () => {
    const noAppendix: readonly NumberNode[] = [
      { id: "front", children: [] },
      { id: "body", children: [] },
      { id: "later", children: [] },
    ];
    expect(
      spelled(noAppendix, numbering({ mainFrom: "body", backFrom: "front" })),
    ).toEqual({
      front: null,
      body: "1",
      later: "2",
    });
    expect(
      spelled(
        [
          { id: "body", children: [] },
          { id: "later", children: [] },
        ],
        numbering({ mainFrom: "body", backFrom: "body" }),
      ),
    ).toEqual({
      body: "1",
      later: "2",
    });

    const withAppendix: readonly NumberNode[] = [
      { id: "body", children: [] },
      { id: "mid", children: [] },
      { id: "app", children: [] },
      { id: "later", children: [] },
    ];
    expect(
      spelled(
        withAppendix,
        numbering({ mainFrom: "body", appendixFrom: "app", backFrom: "mid" }),
      ),
    ).toEqual({
      body: "1",
      mid: "2",
      app: "A",
      later: "B",
    });
    expect(
      spelled(
        withAppendix,
        numbering({ mainFrom: "body", appendixFrom: "app", backFrom: "app" }),
      ),
    ).toEqual({
      body: "1",
      mid: "2",
      app: "A",
      later: "B",
    });
  });

  test("numbers nothing while disabled and leaves the settings unchanged", () => {
    const settings = bookWithParts({ enabled: false });
    const before = cloneSettings(settings);
    const main = settings.main;
    const appendix = settings.appendix;
    const unnumbered = settings.unnumbered;
    const numbers = numberTree(book, settings);
    expect(settings).toEqual(before);
    expect(settings.main).toBe(main);
    expect(settings.appendix).toBe(appendix);
    expect(settings.unnumbered).toBe(unnumbered);
    const blank: Record<string, null> = {};
    for (const id of idsOf(book)) blank[id] = null;
    expect(spellMap(book, settings, numbers)).toEqual(blank);
  });

  test("numbers a book with parts from the scheme defaults", () => {
    const roots: readonly NumberNode[] = [
      {
        id: "P1",
        children: [
          {
            id: "C1",
            children: [{ id: "S1", children: [{ id: "D1", children: [] }] }],
          },
          { id: "C2", children: [] },
        ],
      },
      {
        id: "P2",
        children: [{ id: "C3", children: [{ id: "S2", children: [] }] }],
      },
      { id: "App", children: [{ id: "AS1", children: [] }] },
    ];
    const settings = numbering({
      scheme: "parts",
      appendixFrom: "App",
      main: rulesOf("parts", "main"),
      appendix: rulesOf("parts", "appendix"),
    });
    expect(spelled(roots, settings)).toEqual({
      P1: "I",
      C1: "1",
      S1: "1.1",
      D1: null,
      C2: "2",
      P2: "II",
      C3: "3",
      S2: "3.1",
      App: "A",
      AS1: "A.1",
    });
  });

  test("numbers a book from the scheme defaults and leaves a deeper page blank", () => {
    const roots: readonly NumberNode[] = [
      {
        id: "C1",
        children: [
          {
            id: "S1",
            children: [{ id: "D1", children: [{ id: "E1", children: [] }] }],
          },
          { id: "S2", children: [] },
        ],
      },
      { id: "C2", children: [{ id: "S3", children: [] }] },
    ];
    const settings = numbering({
      scheme: "book",
      main: rulesOf("book", "main"),
      appendix: rulesOf("book", "appendix"),
    });
    expect(spelled(roots, settings)).toEqual({
      C1: "1",
      S1: "1.1",
      D1: null,
      E1: null,
      S2: "1.2",
      C2: "2",
      S3: "2.1",
    });
  });

  test("numbers an article from the scheme defaults", () => {
    const roots: readonly NumberNode[] = [
      { id: "S1", children: [{ id: "D1", children: [] }] },
      { id: "S2", children: [] },
      { id: "App", children: [{ id: "X", children: [] }] },
    ];
    const settings = numbering({
      scheme: "article",
      appendixFrom: "App",
      main: rulesOf("article", "main"),
      appendix: rulesOf("article", "appendix"),
    });
    expect(spelled(roots, settings)).toEqual({
      S1: "1",
      D1: null,
      S2: "2",
      App: "A",
      X: null,
    });
  });
});

describe("parseNumbering", () => {
  test("reads a numbering and keeps the first copy of a repeated unnumbered id", () => {
    const input = stored();
    expect(parseNumbering(input)).toEqual({
      ...input,
      scheme: "parts",
      unnumbered: ["plane", "note", "arc"],
    });
    expect(input.unnumbered).toEqual(["plane", "note", "plane", "arc", "note"]);
  });

  test("rejects an empty main list", () => {
    expect(parseNumbering(stored({ main: [] }))).toBeNull();
  });

  test("rejects an object that omits a field", () => {
    for (const field of [
      "enabled",
      "mainFrom",
      "appendixFrom",
      "backFrom",
      "join",
      "main",
      "appendix",
      "unnumbered",
    ]) {
      const input = stored({ unnumbered: ["note"] });
      delete input[field];
      expect(parseNumbering(input), field).toBeNull();
    }
  });

  test("rejects a value that is not an object", () => {
    for (const value of [null, undefined, "book", 0, true, ["enabled"]]) {
      expect(parseNumbering(value)).toBeNull();
    }
  });

  test("accepts an appendix with no levels", () => {
    expect(parseNumbering(stored({ appendix: [], unnumbered: [] }))).toEqual({
      enabled: true,
      scheme: "parts",
      mainFrom: "curves",
      appendixFrom: "linear",
      backFrom: "bibliography",
      join: ".",
      main: partRules.map((rule) => ({ ...rule })),
      appendix: [
        defaultLevelRule("parts", "appendix", "chapter"),
        defaultLevelRule("parts", "appendix", "section"),
      ],
      unnumbered: [],
    });
  });

  test("rejects an empty-string boundary", () => {
    expect(parseNumbering(stored({ mainFrom: "" }))).toBeNull();
    expect(parseNumbering(stored({ appendixFrom: "" }))).toBeNull();
    expect(parseNumbering(stored({ backFrom: "" }))).toBeNull();
  });

  test("reads a page numbering that has no statement fields", () => {
    expect(parseNumbering(stored())).toEqual({
      enabled: true,
      scheme: "parts",
      mainFrom: "curves",
      appendixFrom: "linear",
      backFrom: "bibliography",
      join: ".",
      main: partRules.map((rule) => ({ ...rule })),
      appendix: letteredAppendix.map((rule) => ({ ...rule })),
      unnumbered: ["plane", "note", "arc"],
    });
    const withStatements = stored({ statements: { within: null, theorem: { relation: "own" } } });
    expect(parseNumbering(withStatements)).toEqual(parseNumbering(stored()));
  });

  test("supplies the book rules while leaving pages unnumbered", () => {
    const numbering = defaultNumbering();
    expect(numbering).toEqual({
      enabled: false,
      scheme: "book",
      mainFrom: null,
      appendixFrom: null,
      backFrom: null,
      join: ".",
      main: bookMainRules,
      appendix: appendixRules,
      unnumbered: [],
    });
    expect(numbering.main).toEqual([
      defaultLevelRule("book", "main", "chapter"),
      defaultLevelRule("book", "main", "section"),
    ]);
    expect(numbering.appendix).toEqual([
      defaultLevelRule("book", "appendix", "chapter"),
      defaultLevelRule("book", "appendix", "section"),
    ]);
    expect(numbering.main[0]).not.toBe(bookMainRules[0]);
    expect(numbering.appendix[0]).not.toBe(appendixRules[0]);
    const edited = numbering.main[0];
    if (edited === undefined) throw new Error("The book has no chapter rule.");
    edited.format = "roman";
    expect(bookMainRules[0]?.format).toBe("arabic");
    expect(defaultNumbering().main[0]?.format).toBe("arabic");
  });

  test("infers the scheme from the length of main when scheme is omitted or unknown", () => {
    const rules = [
      { format: "roman" as const, shownBelow: false, restarts: false },
      { format: "arabic" as const, shownBelow: false, restarts: false },
      { format: "alph" as const, shownBelow: false, restarts: false },
      { format: "Alph" as const, shownBelow: false, restarts: true },
    ];
    const appendix = [
      { format: "roman" as const, shownBelow: false, restarts: true },
      { format: "alph" as const, shownBelow: false, restarts: true },
    ];
    const base = {
      enabled: true,
      mainFrom: null,
      appendixFrom: null,
      backFrom: null,
      join: ".",
      appendix,
      unnumbered: [] as string[],
    };
    const kept = {
      enabled: true,
      mainFrom: null,
      appendixFrom: null,
      backFrom: null,
      join: ".",
      unnumbered: [] as string[],
    };

    expect(parseNumbering({ ...base, main: rules.slice(0, 1) })).toEqual({
      ...kept,
      scheme: "article",
      main: rules.slice(0, 1),
      appendix: appendix.slice(0, 1),
    });
    expect(parseNumbering({ ...base, main: rules.slice(0, 2) })).toEqual({
      ...kept,
      scheme: "book",
      main: rules.slice(0, 2),
      appendix,
    });
    expect(parseNumbering({ ...base, main: rules.slice(0, 3) })).toEqual({
      ...kept,
      scheme: "parts",
      main: rules.slice(0, 3),
      appendix,
    });
    expect(parseNumbering({ ...base, main: rules })).toEqual({
      ...kept,
      scheme: "parts",
      main: rules.slice(0, 3),
      appendix,
    });
    expect(parseNumbering({ ...base, scheme: "lecture-notes", main: rules.slice(0, 2) })).toEqual(
      parseNumbering({ ...base, main: rules.slice(0, 2) }),
    );
  });

  test("fits a stated scheme by position and pads a missing level", () => {
    const chapter = { format: "roman" as const, shownBelow: false, restarts: true };
    const section = { format: "alph" as const, shownBelow: false, restarts: false };
    const extra = { format: "Alph" as const, shownBelow: true, restarts: true };
    const appendix = letteredAppendix.map((rule) => ({ ...rule }));
    const base = {
      enabled: true,
      mainFrom: "curves",
      appendixFrom: "linear",
      backFrom: "bibliography",
      join: ".",
      unnumbered: ["note"],
    };

    expect(parseNumbering({ ...base, scheme: "book", main: [chapter, section, extra], appendix })).toEqual({
      ...base,
      scheme: "book",
      main: [chapter, section],
      appendix,
    });
    expect(parseNumbering({ ...base, scheme: "book", main: [chapter], appendix })).toEqual({
      ...base,
      scheme: "book",
      main: [chapter, defaultLevelRule("book", "main", "section")],
      appendix,
    });
    expect(parseNumbering({ ...base, scheme: "book", main: [chapter, section], appendix: appendix.slice(0, 1) })).toEqual({
      ...base,
      scheme: "book",
      main: [chapter, section],
      appendix: [appendix[0], defaultLevelRule("book", "appendix", "section")],
    });
  });
});

describe("mathematics style", () => {
  test("spells arabic, roman, and alphabetic numerals", () => {
    const spell = mathematics.formatNumeral;
    expect(spell(1, "arabic")).toBe("1");
    expect(spell(1, "Roman")).toBe("I");
    expect(spell(4, "Roman")).toBe("IV");
    expect(spell(9, "Roman")).toBe("IX");
    expect(spell(40, "Roman")).toBe("XL");
    expect(spell(49, "Roman")).toBe("XLIX");
    expect(spell(99, "Roman")).toBe("XCIX");
    expect(spell(1994, "Roman")).toBe("MCMXCIV");
    expect(spell(4, "roman")).toBe("iv");
    expect(spell(1, "alph")).toBe("a");
    expect(spell(26, "alph")).toBe("z");
    expect(spell(27, "alph")).toBe("aa");
    expect(spell(27, "Alph")).toBe("AA");
    expect(spell(0, "arabic")).toBe("0");
    expect(spell(0, "Roman")).toBe("0");
    expect(spell(-1, "alph")).toBe("-1");
  });

  test("joins the parts a number marks as shown", () => {
    const number: PageNumber = {
      range: "main",
      parts: [
        { depth: 0, value: 4, format: "Roman", shown: true },
        { depth: 1, value: 2, format: "arabic", shown: false },
        { depth: 2, value: 27, format: "alph", shown: true },
      ],
    };
    expect(mathematics.formatNumber(number, ".")).toBe("IV.aa");
  });

  test("prints a page's own numeral when that level is hidden from its children", () => {
    const settings = numbering({
      main: [
        { format: "Roman", shownBelow: false, restarts: false },
        { format: "arabic", shownBelow: true, restarts: true },
      ],
    });
    const roots: readonly NumberNode[] = [
      { id: "part", children: [{ id: "chapter", children: [] }] },
    ];
    const numbers = numberTree(roots, settings);
    expect(numbers.get("part")).toEqual({
      range: "main",
      parts: [{ depth: 0, value: 1, format: "Roman", shown: true }],
    });
    expect(numbers.get("chapter")).toEqual({
      range: "main",
      parts: [
        { depth: 0, value: 1, format: "Roman", shown: false },
        { depth: 1, value: 1, format: "arabic", shown: true },
      ],
    });
    const part = numbers.get("part");
    const chapter = numbers.get("chapter");
    if (part === undefined || part === null || chapter === undefined || chapter === null) return;
    expect(mathematics.formatNumber(part, settings.join)).toBe("I");
    expect(mathematics.formatNumber(chapter, settings.join)).toBe("1");
  });

  test("names the three schemes", () => {
    expect(mathematics.schemes).toEqual([
      { name: "parts", label: "Book with parts" },
      { name: "book", label: "Book" },
      { name: "article", label: "Article" },
    ]);
  });

  test("keeps a level whose name survives and fills a new name from the default", () => {
    const chapter = { format: "Roman" as const, shownBelow: true, restarts: false };
    const section = defaultLevelRule("book", "main", "section");
    const appendixChapter = defaultLevelRule("book", "appendix", "chapter");
    const appendixSection = defaultLevelRule("book", "appendix", "section");
    const input: NumberingSettings = {
      enabled: true,
      scheme: "book",
      mainFrom: "C1",
      appendixFrom: "App",
      backFrom: "Back",
      join: ".",
      main: [chapter, section],
      appendix: [appendixChapter, appendixSection],
      unnumbered: ["U"],
    };
    const before = cloneSettings(input);
    const parts = withScheme(input, "parts");
    expect(parts).toEqual({
      ...before,
      scheme: "parts",
      main: [defaultLevelRule("parts", "main", "part"), chapter, section],
      appendix: [appendixChapter, appendixSection],
    });
    expect(parts.main[1]).not.toBe(chapter);
    expect(parts.main[2]).not.toBe(section);
    expect(parts.appendix[0]).not.toBe(appendixChapter);
    expect(parts.appendix[1]).not.toBe(appendixSection);
    expect(parts.main).not.toBe(input.main);
    expect(parts.appendix).not.toBe(input.appendix);
    expect(parts.unnumbered).not.toBe(input.unnumbered);

    const partsChapter = parts.main[1];
    const partsSection = parts.main[2];
    const partsAppendixChapter = parts.appendix[0];
    const partsAppendixSection = parts.appendix[1];
    const article = withScheme(parts, "article");
    expect(article).toEqual({
      ...before,
      scheme: "article",
      main: [section],
      appendix: [appendixSection],
    });
    expect(article.main[0]).not.toBe(partsSection);
    expect(article.appendix[0]).not.toBe(partsAppendixSection);
    expect(article.appendix[0]).not.toEqual(defaultLevelRule("article", "appendix", "section"));

    expect(input.main[0]).toBe(chapter);
    expect(input.main[1]).toBe(section);
    expect(input.appendix[0]).toBe(appendixChapter);
    expect(input.appendix[1]).toBe(appendixSection);
    expect(input).toEqual(before);
    expect(parts.main[1]).toBe(partsChapter);
    expect(parts.main[2]).toBe(partsSection);
    expect(parts.appendix[0]).toBe(partsAppendixChapter);
    expect(parts.appendix[1]).toBe(partsAppendixSection);
  });

  test("joins statement parts with a point and names the preset kinds", () => {
    expect(mathematics.formatStatementNumber({ kind: "lemma", parts: [0, 1] })).toBe("0.1");
    expect(mathematics.formatStatementNumber({ kind: "definition", parts: [1, 2, 1] })).toBe("1.2.1");
    expect(mathematics.formatStatementNumber({ kind: "theorem", parts: [2, 0, 1] })).toBe("2.0.1");
    expect(mathematics.statementLabel("theorem")).toBe("Theorem");
    expect(mathematics.statementLabel("definition")).toBe("Definition");
    expect(mathematics.statementLabel("lemma")).toBe("Lemma");
    expect(mathematics.statementLabel("axiom")).toBe("Axiom");
  });
});
