/**
 * The mathematics style.
 * It spells a structured number and offers the presets a mathematics book starts from.
 * A statement number is the parts joined by a point. It does not require pages to be numbered.
 */

import {
  appendixRules,
  bookMainRules,
  bookWithPartsMainRules,
  type NumberingSettings,
  type NumeralFormat,
  type PageNumber,
  type Preset,
  type PresetName,
  type StatementKind,
  type StatementNumber,
  type Style,
} from "../settings.ts";

const romanPairs: readonly (readonly [number, string])[] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

function roman(value: number): string {
  let remaining = value;
  let out = "";
  for (const [weight, glyph] of romanPairs) {
    while (remaining >= weight) {
      out += glyph;
      remaining -= weight;
    }
  }
  return out;
}

function alphabetic(value: number): string {
  let remaining = value;
  let out = "";
  while (remaining > 0) {
    remaining -= 1;
    out = String.fromCharCode(97 + (remaining % 26)) + out;
    remaining = Math.floor(remaining / 26);
  }
  return out;
}

function formatNumeral(value: number, format: NumeralFormat): string {
  if (!Number.isInteger(value) || value < 1) return String(value);
  if (format === "arabic") return String(value);
  if (format === "roman") return roman(value).toLowerCase();
  if (format === "Roman") return roman(value);
  if (format === "alph") return alphabetic(value);
  return alphabetic(value).toUpperCase();
}

function formatNumber(number: PageNumber, join: string): string {
  return number.parts
    .filter((part) => part.shown)
    .map((part) => formatNumeral(part.value, part.format))
    .join(join);
}

const statementLabels: Record<StatementKind, string> = {
  theorem: "Theorem",
  definition: "Definition",
  lemma: "Lemma",
  axiom: "Axiom",
};

function formatStatementNumber(number: StatementNumber): string {
  const join = number.join ?? ".";
  return number.parts
    .map((part, index) => formatNumeral(part, number.formats?.[index] ?? "arabic"))
    .join(join);
}

function statementLabel(kind: string): string {
  if (kind === "theorem" || kind === "definition" || kind === "lemma" || kind === "axiom") return statementLabels[kind];
  return kind;
}

function sameRules(left: NumberingSettings["main"], right: NumberingSettings["main"]): boolean {
  if (left.length !== right.length) return false;
  return left.every((rule, index) => {
    const other = right[index];
    return (
      other !== undefined &&
      rule.format === other.format &&
      rule.shownBelow === other.shownBelow &&
      rule.restarts === other.restarts
    );
  });
}

function copyRules(rules: typeof bookMainRules): typeof bookMainRules {
  return rules.map((rule) => ({ format: rule.format, shownBelow: rule.shownBelow, restarts: rule.restarts }));
}

const presets: readonly Preset[] = [
  {
    name: "book-with-parts",
    label: "Book with parts",
    join: ".",
    main: copyRules(bookWithPartsMainRules),
    appendix: copyRules(appendixRules),
  },
  {
    name: "book",
    label: "Book",
    join: ".",
    main: copyRules(bookMainRules),
    appendix: copyRules(appendixRules),
  },
  {
    name: "lecture-notes",
    label: "Lecture notes",
    join: ".",
    main: copyRules(bookMainRules),
    appendix: copyRules(appendixRules),
  },
];

/**
 * The preset whose level rules and joiner match `settings`.
 * Book and lecture notes share those rules, and book is the earlier name,
 * so a match on the shared rules is book. Boundaries and `enabled` are ignored.
 */
function matchingPreset(settings: NumberingSettings): PresetName | "custom" {
  for (const preset of presets) {
    if (preset.join === settings.join && sameRules(preset.main, settings.main) && sameRules(preset.appendix, settings.appendix)) {
      return preset.name;
    }
  }
  return "custom";
}

export const mathematics: Style = {
  id: "mathematics",
  presets,
  formatNumeral,
  formatNumber,
  formatStatementNumber,
  statementLabel,
  matchingPreset,
};
