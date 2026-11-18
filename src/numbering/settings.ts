/**
 * The numbering of a notebook, and the style that will later print it.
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

/**
 * What a style contributes.
 * Page numbering and a later theorem numbering are separate: nothing here
 * requires pages to be numbered before a theorem can be.
 */
export type Style = {
  id: BookStyle;
  presets: readonly Preset[];
  formatNumeral: (value: number, format: NumeralFormat) => string;
  formatNumber: (number: PageNumber, join: string) => string;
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
