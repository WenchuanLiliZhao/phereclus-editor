/**
 * The mathematics style.
 * It spells a structured number and names the schemes a mathematics book uses.
 * A statement number is the parts joined by a point. It does not require pages to be numbered.
 */

import type { LevelName, NumeralFormat, PageNumber, StatementKind, StatementNumber, Style } from "../settings.ts";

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
  axiom: "Axiom",
  notation: "Notation",
  proposition: "Proposition",
  corollary: "Corollary",
  lemma: "Lemma",
  problem: "Problem",
  example: "Example",
  note: "Note",
  remark: "Remark",
  postulation: "Postulation",
  solution: "Solution",
};

function formatStatementNumber(number: StatementNumber): string {
  const join = number.join ?? ".";
  return number.parts
    .map((part, index) => formatNumeral(part, number.formats?.[index] ?? "arabic"))
    .join(join);
}

function statementLabel(kind: string): string {
  if (Object.prototype.hasOwnProperty.call(statementLabels, kind)) return statementLabels[kind as StatementKind];
  return kind;
}

const levelWords: Record<LevelName, string> = {
  part: "Part",
  chapter: "Chapter",
  section: "Section",
};

/** The root of an appendix is named Appendix, as LaTeX names it. A page under it is named by its level. */
function pageWord(number: PageNumber, level: LevelName): string {
  if (number.range === "appendix" && number.parts.length === 1) return "Appendix";
  return levelWords[level];
}

const schemes: Style["schemes"] = [
  { name: "parts", label: "Book with parts" },
  { name: "book", label: "Book" },
  { name: "article", label: "Article" },
];

export const mathematics: Style = {
  id: "mathematics",
  schemes,
  formatNumeral,
  formatNumber,
  formatStatementNumber,
  statementLabel,
  pageWord,
};
