/**
 * The numbering of a notebook's pages and statements.
 * A style owns presets and the spelling of a numeral. The core does not.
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

/**
 * The numbering stored with a notebook.
 * `enabled` is the only way to number nothing: the other fields stay, and
 * turning it on again restores them. `main` has at least one level.
 * A boundary is a root page id. Null starts the main matter at the first root,
 * or marks that the appendix or the back matter is absent.
 */
export type NumberingSettings = {
  enabled: boolean;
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

/** A named starting point for the level rules and the joiner. Boundaries are not part of it. */
export type PresetName = "book-with-parts" | "book" | "lecture-notes";

export type Preset = {
  name: PresetName;
  label: string;
  join: string;
  main: readonly LevelRule[];
  appendix: readonly LevelRule[];
};

/** A statement this editor numbers. */
export type StatementKind = "theorem" | "definition" | "lemma" | "axiom";

/**
 * How one statement takes its number.
 * `book` keeps one register through the book, and the number has no prefix.
 * `page` keeps a register on each numbered page, and the number begins with
 * that page's number. On a page without a number there is no prefix, and the
 * register runs on through every such page.
 * `share` uses another statement's register, and so its prefix as well.
 * `sub` continues under the previous statement that is not itself a sub.
 * The parts are that statement's number, then 1, 2, 3, until a statement
 * that is not a sub appears.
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
export type StatementNumbering = {
  readonly theorem: StatementCounter;
  readonly definition: StatementCounter;
  readonly lemma: StatementCounter;
  readonly axiom: StatementCounter;
};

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
 * style spells it.
 */
export type Style = {
  id: BookStyle;
  presets: readonly Preset[];
  formatNumeral: (value: number, format: NumeralFormat) => string;
  formatNumber: (number: PageNumber, join: string) => string;
  formatStatementNumber: (number: StatementNumber) => string;
  statementLabel: (kind: string) => string;
  matchingPreset: (settings: NumberingSettings) => PresetName | "custom";
};

/** Level rules shared by the book preset and the numbering used when a file omits one. */
export const bookMainRules: readonly LevelRule[] = [
  { format: "arabic", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
];

/** Level rules of an appendix in the mathematics style. */
export const appendixRules: readonly LevelRule[] = [
  { format: "Alph", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
];

/** Level rules of a book that numbers its parts. */
export const bookWithPartsMainRules: readonly LevelRule[] = [
  { format: "Roman", shownBelow: true, restarts: false },
  { format: "arabic", shownBelow: true, restarts: true },
  { format: "arabic", shownBelow: true, restarts: true },
];
