/**
 * The labels of ordered lists.
 * A label is a template in the sense of the enumerate package, and the
 * defaults are the labels a LaTeX book gives each depth. The folder stores
 * one set of defaults for every notebook. A bullet list is not configured here.
 */

/** A face the mark may take over the face of the item. */
export type ListFont = "upright" | "bold" | "italic";

/** The label of one enumerate depth, and the face of its mark. */
export type EnumerateLevel = {
  readonly label: string;
  readonly font: ListFont | null;
};

/** The labels an ordered list takes when it does not store one. */
export type ListLabels = {
  readonly enumerate: readonly EnumerateLevel[];
};

/** The counter a template spells. */
export type LabelCounter = "arabic" | "alph" | "Alph" | "roman" | "Roman";

/** One piece of a template: literal text, or the counter. */
export type LabelPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "counter"; readonly counter: LabelCounter };

/** A template split into the pieces that spell one mark. */
export type ParsedLabel = {
  readonly parts: readonly LabelPart[];
};

const ENUMITEM_SOURCE = "\\\\(arabic|alph|Alph|roman|Roman)\\*";
const COUNTERS: Record<string, LabelCounter> = {
  "1": "arabic",
  a: "alph",
  A: "Alph",
  i: "roman",
  I: "Roman",
  arabic: "arabic",
  alph: "alph",
  Alph: "Alph",
  roman: "roman",
  Roman: "Roman",
};

const ROMAN: readonly [number, string][] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The labels a book gives a list that stores none. Each call returns a new object. */
export function defaultListLabels(): ListLabels {
  return {
    enumerate: [
      { label: "1.", font: null },
      { label: "(a)", font: null },
      { label: "i.", font: null },
      { label: "A.", font: null },
    ],
  };
}

/** The entry a depth uses. A depth past the last entry uses the last entry. */
export function levelAt<T>(levels: readonly T[], depth: number): T {
  const last = levels.length - 1;
  if (last < 0) throw new Error("A list label has no level.");
  const index = Math.max(0, Math.floor(depth) - 1);
  return levels[Math.min(index, last)];
}

/**
 * The template an HTML list type names.
 * `a`, `A`, `i`, and `I` are the types a pasted list may carry. Any other type names none.
 */
export function labelFromListType(type: unknown): string | null {
  if (type === "a") return "a.";
  if (type === "A") return "A.";
  if (type === "i") return "i.";
  if (type === "I") return "I.";
  if (type === "1") return "1.";
  return null;
}

function spellRoman(value: number, upper: boolean): string {
  let rest = value;
  let text = "";
  for (const [weight, glyph] of ROMAN) {
    while (rest >= weight) {
      text += glyph;
      rest -= weight;
    }
  }
  return upper ? text.toUpperCase() : text;
}

/** The value of a roman numeral, when the token is that numeral and it lies in the range a counter spells. */
export function romanValue(token: string): number | null {
  const source = token.toLowerCase();
  if (!/^[ivxlcdm]+$/.test(source)) return null;
  const weights: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let total = 0;
  for (let index = 0; index < source.length; index += 1) {
    const current = weights[source[index]] ?? 0;
    const next = weights[source[index + 1]] ?? 0;
    total += current < next ? -current : current;
  }
  if (total < 1 || total > 3999) return null;
  if (spellRoman(total, false) !== source) return null;
  return total;
}

function spellCounter(counter: LabelCounter, value: number): string {
  if (counter === "arabic") return String(value);
  if (counter === "roman" || counter === "Roman") {
    if (value < 1 || value > 3999) return String(value);
    return spellRoman(value, counter === "Roman");
  }
  if (value < 1) return String(value);
  const base = counter === "Alph" ? 65 : 97;
  let rest = value;
  let text = "";
  while (rest > 0) {
    rest -= 1;
    text = String.fromCharCode(base + (rest % 26)) + text;
    rest = Math.floor(rest / 26);
  }
  return text;
}

function parseEnumitem(source: string): ParsedLabel {
  const parts: LabelPart[] = [];
  let cursor = 0;
  for (const match of source.matchAll(new RegExp(ENUMITEM_SOURCE, "g"))) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push({ kind: "text", text: source.slice(cursor, index) });
    const counter = COUNTERS[match[1] ?? ""];
    if (counter) parts.push({ kind: "counter", counter });
    cursor = index + match[0].length;
  }
  if (cursor < source.length) parts.push({ kind: "text", text: source.slice(cursor) });
  return { parts };
}

type Atom = { readonly special: string | null; readonly text: string };

function enumerateAtoms(source: string): Atom[] {
  const atoms: Atom[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer.length === 0) return;
    atoms.push({ special: null, text: buffer });
    buffer = "";
  };
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index] ?? "";
    if (character === "{") {
      flush();
      const end = source.indexOf("}", index + 1);
      if (end < 0) {
        buffer += source.slice(index);
        break;
      }
      atoms.push({ special: null, text: source.slice(index + 1, end) });
      index = end;
      continue;
    }
    if (character in COUNTERS && character !== "arabic") {
      flush();
      atoms.push({ special: character, text: character });
      continue;
    }
    buffer += character;
  }
  flush();
  return atoms;
}

/**
 * Split a template into literal text and its counter.
 * A template that names an enumitem counter treats every other character as literal.
 * Otherwise a `1` outside braces is the counter, and the letters around it are literal.
 * With no `1`, the first of `a`, `A`, `i`, and `I` outside braces is the counter.
 */
export function parseLabel(source: string): ParsedLabel {
  if (new RegExp(ENUMITEM_SOURCE).test(source)) return parseEnumitem(source);
  const atoms = enumerateAtoms(source);
  let chosen = atoms.findIndex((atom) => atom.special === "1");
  if (chosen < 0) chosen = atoms.findIndex((atom) => atom.special !== null);
  const parts: LabelPart[] = [];
  atoms.forEach((atom, index) => {
    if (index === chosen && atom.special) {
      const counter = COUNTERS[atom.special];
      if (counter) parts.push({ kind: "counter", counter });
      return;
    }
    if (atom.text.length > 0) parts.push({ kind: "text", text: atom.text });
  });
  return { parts };
}

/** The mark a template spells for the value `n`. A template with no counter spells the same text for every value. */
export function spellLabel(source: string, value: number): string {
  return parseLabel(source).parts.map((part) => (part.kind === "text" ? part.text : spellCounter(part.counter, value))).join("");
}

/**
 * The template and the start a parenthesized marker names.
 * A roman numeral, and the single letters `i`, `v`, and `x`, name the roman templates.
 * Any other single letter names the alphabetic templates. A marker that names neither is null.
 */
export function parenLabel(token: string): { template: string; start: number } | null {
  const letter = /^[a-z]$/i.test(token) && !/^[ivx]$/i.test(token);
  if (letter) {
    const upper = token === token.toUpperCase();
    return { template: upper ? "(A)" : "(a)", start: token.toLowerCase().charCodeAt(0) - 96 };
  }
  const upper = /^[IVXLCDM]+$/.test(token);
  const lower = /^[ivxlcdm]+$/.test(token);
  const value = upper || lower ? romanValue(token) : null;
  const romanStart = token.length > 1 || /^[ivx]$/i.test(token);
  if (value !== null && romanStart && (upper || lower)) {
    return { template: upper ? "(I)" : "(i)", start: value };
  }
  return null;
}

function readFont(value: unknown): ListFont | null {
  if (value === "upright" || value === "bold" || value === "italic") return value;
  return null;
}

function parseEnumerate(value: unknown): EnumerateLevel[] {
  const base = defaultListLabels().enumerate;
  if (!Array.isArray(value)) return base.map((level) => ({ ...level }));
  const levels: EnumerateLevel[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (isRecord(item) && typeof item.label === "string" && item.label.trim() !== "") {
      levels.push({ label: item.label, font: readFont(item.font) });
      continue;
    }
    const fallback = base[index];
    if (fallback) levels.push({ ...fallback });
  }
  if (levels.length === 0) return base.map((level) => ({ ...level }));
  for (let index = levels.length; index < base.length; index += 1) {
    const fallback = base[index];
    if (fallback) levels.push({ ...fallback });
  }
  return levels;
}

/**
 * Read the labels a folder stores.
 * A missing list, and a level that is not usable, take the default.
 * Levels past the four a book defines are kept. A stored itemize list is ignored.
 */
export function parseListLabels(value: unknown): ListLabels {
  const record = isRecord(value) ? value : {};
  return { enumerate: parseEnumerate(record.enumerate) };
}

/** The labels as they are stored. A face that is unset is left out. */
export function formatListLabels(lists: ListLabels): {
  enumerate: { label: string; font?: ListFont }[];
} {
  return {
    enumerate: lists.enumerate.map((level) => (level.font ? { label: level.label, font: level.font } : { label: level.label })),
  };
}

let bound = defaultListLabels();
let version = 0;

function sameLabels(left: ListLabels, right: ListLabels): boolean {
  if (left.enumerate.length !== right.enumerate.length) return false;
  for (let index = 0; index < left.enumerate.length; index += 1) {
    const a = left.enumerate[index];
    const b = right.enumerate[index];
    if (!a || !b || a.label !== b.label || a.font !== b.font) return false;
  }
  return true;
}

/** The labels the marks use. An unchanged value does not move the version. */
export function bindListLabels(lists: ListLabels): void {
  const next = { enumerate: lists.enumerate.map((level) => ({ ...level })) };
  if (sameLabels(bound, next)) return;
  bound = next;
  version += 1;
}

/** The labels last given to the marks. */
export function listLabels(): ListLabels {
  return bound;
}

/** The version of the bound labels. A mark is drawn again when it changes. */
export function listLabelVersion(): number {
  return version;
}
