/**
 * The numbering of a notebook's pages and statements.
 * A style owns the structures and the spelling of a numeral. The core does not spell a number.
 */

/** The styles this editor can store. Mathematics is the only one so far. */
export type BookStyle = "mathematics";

/** A numeral. Further styles may add spellings; the core does not assume these are the only ones. */
export type NumeralFormat = "arabic" | "roman" | "Roman" | "alph" | "Alph";

/**
 * One depth of a numbering.
 * `shownBelow` carries this depth's numeral into the numbers under it.
 * `restarts` begins this depth again under each new page of the depth above.
 * At the first depth there is no depth above, so `restarts` changes nothing.
 */
export type LevelRule = {
  format: NumeralFormat;
  shownBelow: boolean;
  restarts: boolean;
};

/** A structure whose level list fixes the depth of numbering. */
export type NumberingScheme = "parts" | "book" | "article";

/** The name a scheme gives to one index of a level list. */
export type LevelName = "part" | "chapter" | "section";

/**
 * The names of the main-matter levels, from the root downward.
 * Parts has a part, a chapter, and a section. A book has a chapter and a section.
 * An article has a section.
 */
export const schemeLevels: Record<NumberingScheme, readonly LevelName[]> = {
  parts: ["part", "chapter", "section"],
  book: ["chapter", "section"],
  article: ["section"],
};

/**
 * The names of the appendix levels, from the appendix root downward.
 * Parts and a book have a chapter and a section. An article has a section.
 */
export const appendixLevels: Record<NumberingScheme, readonly LevelName[]> = {
  parts: ["chapter", "section"],
  book: ["chapter", "section"],
  article: ["section"],
};

/**
 * The rule a level takes when a scheme gains that name.
 * Each call returns a new object.
 * In the main matter, a part is Roman and is not carried downward, a chapter is arabic and is carried, and a section is arabic, carried, and restarted.
 * In an appendix, a chapter is `Alph`, carried, and not restarted. A section is arabic, carried, and restarted, except under an article, where the section is `Alph`, carried, and not restarted.
 */
export function defaultLevelRule(
  scheme: NumberingScheme,
  range: "main" | "appendix",
  name: LevelName,
): LevelRule {
  if (range === "appendix") {
    if (name === "section" && scheme === "article") {
      return { format: "Alph", shownBelow: true, restarts: false };
    }
    if (name === "section") return { format: "arabic", shownBelow: true, restarts: true };
    return { format: "Alph", shownBelow: true, restarts: false };
  }
  switch (name) {
    case "part":
      return { format: "Roman", shownBelow: false, restarts: false };
    case "chapter":
      return { format: "arabic", shownBelow: true, restarts: false };
    case "section":
      return { format: "arabic", shownBelow: true, restarts: true };
  }
}

/**
 * The numbering stored with a notebook.
 * `enabled` is the only way to number nothing: the other fields stay, and
 * turning it on again restores them. `scheme` names the levels, and the depth
 * is the length of that scheme. `main` has at least one level.
 * A boundary is a root page id. Null starts the main matter at the first root,
 * or marks that the appendix or the back matter is absent.
 */
export type NumberingSettings = {
  enabled: boolean;
  scheme: NumberingScheme;
  mainFrom: string | null;
  appendixFrom: string | null;
  backFrom: string | null;
  join: string;
  main: readonly LevelRule[];
  appendix: readonly LevelRule[];
  unnumbered: readonly string[];
};

/** A page, as much of it as numbering needs. */
export type NumberNode = {
  id: string;
  children: readonly NumberNode[];
};

/** Front matter and back matter are omitted: those pages have no number. */
export type MatterRange = "main" | "appendix";

/**
 * One component of a page's number.
 * `shown` is whether this component is printed in this page's number.
 * A page always shows its own component. An ancestor is shown when that
 * ancestor's rule carries it downward.
 */
export type NumberPart = {
  depth: number;
  value: number;
  format: NumeralFormat;
  shown: boolean;
};

/** The number of one page, before a style spells it. */
export type PageNumber = {
  range: MatterRange;
  parts: readonly NumberPart[];
};

/**
 * A statement this editor numbers, in the order the settings list them.
 * The order is the order of the numbered statements in the foundations preamble.
 */
export const statementKinds = [
  "theorem",
  "definition",
  "axiom",
  "notation",
  "proposition",
  "corollary",
  "lemma",
  "problem",
  "example",
  "note",
  "remark",
  "postulation",
  "solution",
] as const;

/** A statement this editor numbers. */
export type StatementKind = (typeof statementKinds)[number];

/**
 * How one statement takes its number.
 * `book` keeps one register through the book, and the number has no prefix.
 * `page` keeps a register on the host. The number begins with the host's
 * number, and a level of the structure below the host is zero. The host is
 * the page when that page has a number. A page deeper than the numbered
 * levels takes the nearest numbered ancestor, which already stands at the
 * last level, so no zero is added and the register continues. A page in
 * `unnumbered`, or one with an ancestor in `unnumbered`, and a page of the
 * front or back matter, share one register and have no prefix.
 * `share` uses another statement's register, and so its prefix as well.
 * `sub` continues under the previous statement that is numbered within a
 * page and is not itself a sub. The parts are that statement's number, then
 * 1, 2, 3, until a statement that is not a sub appears. A statement numbered
 * through the book ends that run and is not a parent. Before any parent, and
 * after such a statement, the parent is the host's number, with a zero for
 * each level below the host, followed by 0.
 */
export type StatementCounter =
  | { readonly relation: "book" }
  | { readonly relation: "page" }
  | { readonly relation: "share"; readonly with: string }
  | { readonly relation: "sub" };

/** The counter of a statement this notebook adds. `id` is the kind stored on the statement. */
export type ExtraStatementCounter = {
  readonly id: string;
  readonly counter: StatementCounter;
};

/** The counter of each preset statement. Each kind sets its own. */
export type StatementNumbering = { readonly [K in StatementKind]: StatementCounter };

/** One statement, as much of it as numbering needs. A kind this notebook adds uses the counter stored with that statement. */
export type StatementOccurrence = {
  readonly id: string;
  readonly kind: string;
  readonly pageId: string;
  readonly chain: readonly string[];
};

/**
 * The number of one statement, before a style spells it.
 * `formats` spells each part. A missing format is arabic. `join` is the mark
 * between parts. A missing join is a point. When the prefix is a page number,
 * the leading formats and the join are that page's.
 */
export type StatementNumber = {
  readonly kind: string;
  readonly parts: readonly number[];
  readonly formats?: readonly NumeralFormat[];
  readonly join?: string;
};

/**
 * What a style contributes.
 * Page numbering and statement numbering are separate. A statement can be
 * numbered when no page is. The core returns the structured number, and the
 * style spells it. `schemes` names the structures the style offers.
 * `pageWord` is the word a reference to a numbered page sets before its number.
 */
export type Style = {
  id: BookStyle;
  schemes: readonly { name: NumberingScheme; label: string }[];
  formatNumeral: (value: number, format: NumeralFormat) => string;
  formatNumber: (number: PageNumber, join: string) => string;
  formatStatementNumber: (number: StatementNumber) => string;
  statementLabel: (kind: string) => string;
  pageWord: (number: PageNumber, level: LevelName) => string;
};

/** Level rules of the book scheme, and of the numbering used when a file omits one. A chapter, then a section. */
export const bookMainRules: readonly LevelRule[] = [
  { format: "arabic", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
];

/** Level rules of an appendix in the book scheme. A chapter, then a section. The parts scheme uses the same two rules. */
export const appendixRules: readonly LevelRule[] = [
  { format: "Alph", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
];

/**
 * Level rules the walker tests pass for a book that numbers its parts.
 * The part numeral is shown below, and a chapter restarts.
 */
export const bookWithPartsMainRules: readonly LevelRule[] = [
  { format: "Roman", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
  { format: "arabic", shownBelow: true, restarts: true },
];
