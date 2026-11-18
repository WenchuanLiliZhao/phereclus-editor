/**
 * The numbers of a page tree, the reading of a stored numbering, and the
 * spelling the mathematics style gives a number.
 */

import { describe, expect, test } from "vitest";
import {
  defaultNumbering,
  defaultStatementNumbering,
  numberStatements,
  numberTree,
  parseNumbering,
  parseStatementNumbering,
  styleOf,
  type NumberingSettings,
  type NumberNode,
  type PageNumber,
  type PresetName,
  type StatementKind,
  type StatementNumbering,
  type StatementOccurrence,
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

const partRules = [
  { format: "Roman", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
  { format: "arabic", shownBelow: true, restarts: true },
] as const satisfies NumberingSettings["main"];

const letteredAppendix = [
  { format: "Alph", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
] as const satisfies NumberingSettings["appendix"];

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
    mainFrom: settings.mainFrom,
    appendixFrom: settings.appendixFrom,
    backFrom: settings.backFrom,
    join: settings.join,
    main: settings.main.map((rule) => ({ ...rule })),
    appendix: settings.appendix.map((rule) => ({ ...rule })),
    unnumbered: [...settings.unnumbered],
  };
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

function presetSettings(name: PresetName): NumberingSettings {
  const preset = mathematics.presets.find((item) => item.name === name);
  if (preset === undefined) throw new Error(`The preset ${name} is missing.`);
  return {
    enabled: true,
    mainFrom: null,
    appendixFrom: null,
    backFrom: null,
    join: preset.join,
    main: preset.main.map((rule) => ({ ...rule })),
    appendix: preset.appendix.map((rule) => ({ ...rule })),
    unnumbered: [],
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
});

describe("parseNumbering", () => {
  test("reads a numbering and keeps the first copy of a repeated unnumbered id", () => {
    const input = stored();
    expect(parseNumbering(input)).toEqual({
      ...input,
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
      mainFrom: "curves",
      appendixFrom: "linear",
      backFrom: "bibliography",
      join: ".",
      main: partRules.map((rule) => ({ ...rule })),
      appendix: [],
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
    const bookPreset = mathematics.presets.find((preset) => preset.name === "book");
    expect(bookPreset).toBeDefined();
    if (bookPreset === undefined) return;
    expect(defaultNumbering()).toEqual({
      enabled: false,
      mainFrom: null,
      appendixFrom: null,
      backFrom: null,
      join: ".",
      main: bookPreset.main,
      appendix: bookPreset.appendix,
      unnumbered: [],
    });
    expect(bookPreset.main).toEqual(bookMainRules);
    expect(bookPreset.appendix).toEqual(appendixRules);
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

  test("lists the three mathematics presets in order", () => {
    expect(mathematics.presets.map((preset) => [preset.name, preset.label, preset.join])).toEqual([
      ["book-with-parts", "Book with parts", "."],
      ["book", "Book", "."],
      ["lecture-notes", "Lecture notes", "."],
    ]);
    expect(mathematics.presets[0]?.main).toEqual(bookWithPartsMainRules);
    expect(mathematics.presets[0]?.appendix).toEqual(appendixRules);
    expect(mathematics.presets[2]?.main).toEqual(bookMainRules);
    expect(mathematics.presets[2]?.appendix).toEqual(appendixRules);
  });

  test("matches the earliest preset with the same rules and joiner", () => {
    expect(mathematics.matchingPreset(presetSettings("book-with-parts"))).toBe("book-with-parts");
    expect(mathematics.matchingPreset(presetSettings("book"))).toBe("book");
    expect(mathematics.matchingPreset(presetSettings("lecture-notes"))).toBe("book");
    expect(mathematics.matchingPreset({ ...presetSettings("book"), join: "-" })).toBe("custom");
    expect(
      mathematics.matchingPreset({
        ...presetSettings("book-with-parts"),
        enabled: false,
        mainFrom: "curves",
        appendixFrom: "linear",
        backFrom: "bibliography",
      }),
    ).toBe("book-with-parts");
    expect(
      mathematics.matchingPreset({
        ...presetSettings("book"),
        enabled: false,
        mainFrom: "chapter",
        appendixFrom: "appendix",
        backFrom: "back",
      }),
    ).toBe("book");
  });

  test("leaves the default rules in place when a copy of a preset is edited", () => {
    const before = defaultNumbering();
    const mainBefore = bookMainRules.map((rule) => ({ ...rule }));
    const partsBefore = bookWithPartsMainRules.map((rule) => ({ ...rule }));
    const appendixBefore = appendixRules.map((rule) => ({ ...rule }));
    for (const preset of mathematics.presets) {
      const applied: NumberingSettings = {
        ...before,
        enabled: true,
        mainFrom: "chapter",
        appendixFrom: "appendix",
        backFrom: "bibliography",
        join: preset.join,
        main: preset.main.map((rule) => ({ ...rule })),
        appendix: preset.appendix.map((rule) => ({ ...rule })),
        unnumbered: ["note"],
      };
      for (const rule of applied.main) {
        rule.format = "roman";
        rule.shownBelow = false;
        rule.restarts = true;
      }
      for (const rule of applied.appendix) {
        rule.format = "alph";
        rule.shownBelow = false;
        rule.restarts = true;
      }
      applied.join = "-";
    }
    expect(defaultNumbering()).toEqual(before);
    expect(bookMainRules).toEqual(mainBefore);
    expect(bookWithPartsMainRules).toEqual(partsBefore);
    expect(appendixRules).toEqual(appendixBefore);
    const fresh = defaultNumbering();
    const [partsPreset, bookPreset, notesPreset] = mathematics.presets;
    if (partsPreset === undefined || bookPreset === undefined || notesPreset === undefined) {
      throw new Error("The mathematics presets are missing.");
    }
    expect(fresh.main[0]).not.toBe(bookMainRules[0]);
    expect(fresh.appendix[0]).not.toBe(appendixRules[0]);
    expect(partsPreset.main[0]).not.toBe(bookWithPartsMainRules[0]);
    expect(bookPreset.main[0]).not.toBe(bookMainRules[0]);
    expect(notesPreset.main[0]).not.toBe(bookMainRules[0]);
    expect(partsPreset.appendix[0]).not.toBe(appendixRules[0]);
    expect(bookPreset.appendix[0]).not.toBe(appendixRules[0]);
    expect(notesPreset.appendix[0]).not.toBe(appendixRules[0]);
  });

  test("joins statement parts with a point and names the three kinds", () => {
    expect(mathematics.formatStatementNumber({ kind: "lemma", parts: [0, 1] })).toBe("0.1");
    expect(mathematics.formatStatementNumber({ kind: "definition", parts: [1, 2, 1] })).toBe("1.2.1");
    expect(mathematics.formatStatementNumber({ kind: "theorem", parts: [2, 0, 1] })).toBe("2.0.1");
    expect(mathematics.statementLabel("theorem")).toBe("Theorem");
    expect(mathematics.statementLabel("definition")).toBe("Definition");
    expect(mathematics.statementLabel("lemma")).toBe("Lemma");
  });
});

function occurrence(id: string, kind: StatementKind, pageId: string, chain: readonly string[]): StatementOccurrence {
  return { id, kind, pageId, chain };
}

function spellStatements(
  occurrences: readonly StatementOccurrence[],
  roots: readonly NumberNode[],
  settings: StatementNumbering,
  numbering?: NumberingSettings,
): string[] {
  const numbers = numberStatements(occurrences, roots, settings, numbering);
  return occurrences.map((item) => {
    const number = numbers.get(item.id);
    if (number === undefined) throw new Error(`The map has no entry for ${item.id}.`);
    return `${mathematics.statementLabel(number.kind)} ${mathematics.formatStatementNumber(number)}`;
  });
}

describe("numberStatements", () => {
  test("numbers a theorem, a shared lemma, and an own definition through the book", () => {
    const chain = ["page"];
    const occurrences = [
      occurrence("t", "theorem", "page", chain),
      occurrence("l", "lemma", "page", chain),
      occurrence("d", "definition", "page", chain),
    ];
    const numbers = numberStatements(occurrences, [{ id: "page", children: [] }], defaultStatementNumbering());
    expect(numbers.get("t")?.parts).toEqual([1]);
    expect(numbers.get("l")?.parts).toEqual([2]);
    expect(numbers.get("d")?.parts).toEqual([1]);
    expect(spellStatements(occurrences, [{ id: "page", children: [] }], defaultStatementNumbering())).toEqual([
      "Theorem 1",
      "Lemma 2",
      "Definition 1",
    ]);
  });

  test("numbers two roots and a definition under a shared theorem", () => {
    const settings: StatementNumbering = {
      within: 0,
      theorem: { relation: "own" },
      lemma: { relation: "share", with: "theorem" },
      definition: { relation: "sub", of: "theorem" },
    };
    const roots: readonly NumberNode[] = [
      { id: "a", children: [] },
      { id: "b", children: [] },
    ];
    const occurrences = [
      occurrence("t1", "theorem", "a", ["a"]),
      occurrence("l1", "lemma", "a", ["a"]),
      occurrence("d1", "definition", "a", ["a"]),
      occurrence("t2", "theorem", "a", ["a"]),
      occurrence("d2", "definition", "b", ["b"]),
      occurrence("t3", "theorem", "b", ["b"]),
    ];
    const numbers = numberStatements(occurrences, roots, settings);
    expect(occurrences.map((item) => numbers.get(item.id)?.parts)).toEqual([
      [1, 1],
      [1, 2],
      [1, 2, 1],
      [1, 3],
      [2, 0, 1],
      [2, 1],
    ]);
    expect(spellStatements(occurrences, roots, settings)).toEqual([
      "Theorem 1.1",
      "Lemma 1.2",
      "Definition 1.2.1",
      "Theorem 1.3",
      "Definition 2.0.1",
      "Theorem 2.1",
    ]);
  });

  test("prints a parent that has never stepped as zero", () => {
    const settings: StatementNumbering = {
      within: null,
      theorem: { relation: "own" },
      definition: { relation: "own" },
      lemma: { relation: "sub", of: "theorem" },
    };
    const occurrences = [
      occurrence("l1", "lemma", "page", ["page"]),
      occurrence("l2", "lemma", "page", ["page"]),
    ];
    expect(spellStatements(occurrences, [{ id: "page", children: [] }], settings)).toEqual([
      "Lemma 0.1",
      "Lemma 0.2",
    ]);
  });

  test("gives a page its within number even when that page holds no statement", () => {
    const settings: StatementNumbering = {
      within: 0,
      theorem: { relation: "own" },
      definition: { relation: "own" },
      lemma: { relation: "own" },
    };
    const numbers = numberStatements(
      [occurrence("only", "theorem", "b", ["b"])],
      [
        { id: "a", children: [] },
        { id: "b", children: [] },
      ],
      settings,
    );
    expect(numbers.get("only")?.parts).toEqual([2, 1]);
  });

  test("keeps the later number when an id is repeated", () => {
    const settings = defaultStatementNumbering();
    const occurrences = [
      occurrence("same", "theorem", "page", ["page"]),
      occurrence("same", "theorem", "page", ["page"]),
    ];
    expect(numberStatements(occurrences, [], settings).get("same")?.parts).toEqual([2]);
  });

  test("spells the schematic line for the default and for a definition under a theorem", () => {
    const roots: readonly NumberNode[] = [{ id: "schematic", children: [] }];
    const chain = ["schematic"];
    const occurrences = [
      occurrence("theorem", "theorem", "schematic", chain),
      occurrence("lemma", "lemma", "schematic", chain),
      occurrence("definition", "definition", "schematic", chain),
    ];
    expect(spellStatements(occurrences, roots, defaultStatementNumbering()).join(", ")).toBe(
      "Theorem 1, Lemma 2, Definition 1",
    );
    const under: StatementNumbering = {
      within: 0,
      theorem: { relation: "own" },
      lemma: { relation: "share", with: "theorem" },
      definition: { relation: "sub", of: "theorem" },
    };
    expect(spellStatements(occurrences, roots, under).join(", ")).toBe(
      "Theorem 1.1, Lemma 1.2, Definition 1.2.1",
    );
  });

  test("numbers through the book across pages when within is null", () => {
    const roots: readonly NumberNode[] = [
      { id: "a", children: [{ id: "a1", children: [] }] },
      { id: "b", children: [] },
    ];
    const occurrences = [
      occurrence("t1", "theorem", "a", ["a"]),
      occurrence("l1", "lemma", "a1", ["a", "a1"]),
      occurrence("d1", "definition", "b", ["b"]),
      occurrence("t2", "theorem", "b", ["b"]),
    ];
    expect(spellStatements(occurrences, roots, defaultStatementNumbering())).toEqual([
      "Theorem 1",
      "Lemma 2",
      "Definition 1",
      "Theorem 3",
    ]);
  });

  test("a statement at the index depth takes the page number, and the page one level above inserts 0", () => {
    const roots: readonly NumberNode[] = [
      { id: "front", children: [] },
      { id: "part", children: [{ id: "section", children: [] }] },
    ];
    const numbering: NumberingSettings = {
      ...defaultNumbering(),
      enabled: true,
      mainFrom: "part",
      main: [
        { format: "Roman", shownBelow: true, restarts: true },
        { format: "arabic", shownBelow: true, restarts: true },
      ],
    };
    const settings: StatementNumbering = {
      within: 1,
      theorem: { relation: "own" },
      definition: { relation: "own" },
      lemma: { relation: "share", with: "theorem" },
    };
    const occurrences = [
      occurrence("on-part", "theorem", "part", ["part"]),
      occurrence("first", "theorem", "section", ["part", "section"]),
      occurrence("second", "lemma", "section", ["part", "section"]),
      occurrence("plain", "theorem", "front", ["front"]),
    ];
    expect(spellStatements(occurrences, roots, settings, numbering)).toEqual([
      "Theorem I.0.1",
      "Theorem I.1.1",
      "Lemma I.1.2",
      "Theorem 1",
    ]);
  });

  test("resets when the page id at the within depth changes", () => {
    const settings: StatementNumbering = {
      within: 1,
      theorem: { relation: "own" },
      definition: { relation: "own" },
      lemma: { relation: "own" },
    };
    const roots: readonly NumberNode[] = [
      {
        id: "part",
        children: [
          { id: "ch1", children: [{ id: "sec", children: [] }] },
          { id: "ch2", children: [] },
        ],
      },
      { id: "part2", children: [{ id: "ch3", children: [] }] },
    ];
    const occurrences = [
      occurrence("t1", "theorem", "ch1", ["part", "ch1"]),
      occurrence("t2", "theorem", "sec", ["part", "ch1", "sec"]),
      occurrence("l1", "lemma", "sec", ["part", "ch1", "sec"]),
      occurrence("t3", "theorem", "ch2", ["part", "ch2"]),
      occurrence("l2", "lemma", "ch2", ["part", "ch2"]),
      occurrence("t4", "theorem", "ch3", ["part2", "ch3"]),
    ];
    expect(spellStatements(occurrences, roots, settings)).toEqual([
      "Theorem 1.1",
      "Theorem 1.2",
      "Lemma 1.1",
      "Theorem 2.1",
      "Lemma 2.1",
      "Theorem 3.1",
    ]);
  });

  test("an unnumbered page does not change statement numbers", () => {
    const roots: readonly NumberNode[] = [
      {
        id: "chapter",
        children: [
          { id: "first", children: [] },
          { id: "middle", children: [] },
          { id: "third", children: [] },
        ],
      },
    ];
    expect(spelled(roots, numbering({ unnumbered: ["middle"] }))).toEqual({
      chapter: "1",
      first: "1.1",
      middle: null,
      third: "1.2",
    });
    const settings: StatementNumbering = {
      within: 1,
      theorem: { relation: "own" },
      definition: { relation: "own" },
      lemma: { relation: "own" },
    };
    const occurrences = [
      occurrence("t1", "theorem", "first", ["chapter", "first"]),
      occurrence("t2", "theorem", "middle", ["chapter", "middle"]),
      occurrence("t3", "theorem", "third", ["chapter", "third"]),
    ];
    expect(spellStatements(occurrences, roots, settings)).toEqual([
      "Theorem 1.1",
      "Theorem 2.1",
      "Theorem 3.1",
    ]);
  });
});

function statementSettings(patch: Partial<StatementNumbering> = {}): StatementNumbering {
  const base = defaultStatementNumbering();
  return {
    within: patch.within === undefined ? base.within : patch.within,
    theorem: patch.theorem ?? base.theorem,
    definition: patch.definition ?? base.definition,
    lemma: patch.lemma ?? base.lemma,
  };
}

describe("parseStatementNumbering", () => {
  test("reads the default and returns a fresh object", () => {
    const input = {
      within: null,
      theorem: { relation: "own" },
      definition: { relation: "own" },
      lemma: { relation: "share", with: "theorem" },
      note: "ignored",
    };
    const parsed = parseStatementNumbering(input);
    expect(parsed).toEqual(defaultStatementNumbering());
    expect(parsed).not.toBe(input);
    expect(parsed?.theorem).not.toBe(input.theorem);
    expect(parsed?.lemma).not.toBe(input.lemma);
    const first = defaultStatementNumbering();
    const second = defaultStatementNumbering();
    expect(first).not.toBe(second);
    expect(first.theorem).not.toBe(second.theorem);
    expect(first.lemma).not.toBe(second.lemma);
  });

  test("rejects a missing sibling, a share cycle, and a kind that shares and is sub", () => {
    expect(parseStatementNumbering(null)).toBeNull();
    expect(parseStatementNumbering({})).toBeNull();
    const missing = {
      within: null,
      theorem: { relation: "own" },
      definition: { relation: "own" },
    };
    expect(parseStatementNumbering(missing)).toBeNull();
    expect(
      parseStatementNumbering(
        statementSettings({
          theorem: { relation: "share", with: "lemma" },
          lemma: { relation: "share", with: "theorem" },
        }),
      ),
    ).toBeNull();
    expect(
      parseStatementNumbering(
        statementSettings({
          theorem: { relation: "sub", of: "lemma" },
          lemma: { relation: "sub", of: "theorem" },
        }),
      ),
    ).toBeNull();
    expect(
      parseStatementNumbering(
        statementSettings({
          theorem: { relation: "share", with: "lemma" },
          lemma: { relation: "sub", of: "theorem" },
        }),
      ),
    ).toBeNull();
  });

  test("keeps a share of a sub and a sub of a share when the walk does not repeat a kind", () => {
    expect(
      parseStatementNumbering(
        statementSettings({
          definition: { relation: "sub", of: "theorem" },
          lemma: { relation: "share", with: "definition" },
        }),
      ),
    ).toEqual(
      statementSettings({
        definition: { relation: "sub", of: "theorem" },
        lemma: { relation: "share", with: "definition" },
      }),
    );
    expect(
      parseStatementNumbering(
        statementSettings({
          lemma: { relation: "share", with: "theorem" },
          definition: { relation: "sub", of: "lemma" },
        }),
      ),
    ).not.toBeNull();
  });

  test("rejects a counter that names the wrong sibling or a bad within", () => {
    expect(parseStatementNumbering(statementSettings({ within: -1 }))).toBeNull();
    expect(parseStatementNumbering(statementSettings({ within: 1.5 }))).toBeNull();
    expect(parseStatementNumbering({ ...statementSettings(), within: "0" })).toBeNull();
    expect(parseStatementNumbering(statementSettings({ theorem: { relation: "own", with: "lemma" } as never }))).toBeNull();
    expect(parseStatementNumbering(statementSettings({ theorem: { relation: "share", with: "theorem" } }))).toBeNull();
    expect(
      parseStatementNumbering(statementSettings({ lemma: { relation: "sub", of: "lemma", with: "theorem" } as never })),
    ).toBeNull();
    expect(parseStatementNumbering(statementSettings({ within: 0 }))?.within).toBe(0);
    expect(parseStatementNumbering({ ...statementSettings(), within: "page" })).toBeNull();
  });
});
