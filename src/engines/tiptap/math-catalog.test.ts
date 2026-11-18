/**
 * A survey of the macros in the base and ams tables, plus the commands
 * ordinary mathematical writing expects beyond those tables.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { formulaDiagnosis } from "./math-face.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const mappingFiles = [
  "node_modules/@mathjax/src/mjs/input/tex/base/BaseMappings.js",
  "node_modules/@mathjax/src/mjs/input/tex/ams/AmsMappings.js",
].map((file) => join(root, file));

function namesIn(source: string): string[] {
  const found = new Set<string>();
  const pattern = /^\s{4}(?:'\\(\\[^']+)'|"\\(\\[^"]+)"|([A-Za-z][\w]*))\s*:/gm;
  for (const match of source.matchAll(pattern)) {
    const name = match[1] ?? match[2] ?? match[3];
    if (name) found.add(name.replace(/^\\/, ""));
  }
  return [...found];
}

function attempts(name: string): string[] {
  return [
    `\\${name}`,
    `\\${name}{x}`,
    `\\${name}{x}{y}`,
    `\\begin{${name}} a & b \\\\ c & d \\end{${name}}`,
  ];
}

function classify(name: string): { name: string; status: string; detail: string } {
  let undefinedCount = 0;
  let last = "";
  for (const source of attempts(name)) {
    const detail = formulaDiagnosis(source);
    last = detail;
    if (detail === "ok" || detail === "blank") return { name, status: detail, detail };
    if (detail === "retry") return { name, status: "retry", detail };
    if (detail.includes("Undefined control sequence")) undefinedCount += 1;
  }
  if (undefinedCount === attempts(name).length) return { name, status: "missing", detail: last };
  return { name, status: "defined", detail: last };
}

const samples = [
  "\\mathcal{A}",
  "\\mathscr{A}",
  "\\mathfrak{A}",
  "\\mathbb{R}",
  "\\mathbf{A}",
  "\\mathsf{A}",
  "\\mathtt{A}",
  "\\mathit{A}",
  "\\mathrm{A}",
  "\\boldsymbol{A}",
  "\\pmb{A}",
  "\\hat{a}",
  "\\vec{a}",
  "\\overline{ab}",
  "\\sqrt{x}",
  "\\sqrt[3]{x}",
  "\\frac{a}{b}",
  "\\binom{n}{k}",
  "\\left( \\frac{a}{b} \\right)",
  "\\sum_{i=1}^{n} i",
  "\\int_{0}^{1} x \\, dx",
  "\\lim_{x \\to 0} \\sin x",
  "\\alpha + \\Gamma",
  "\\leqslant \\geqslant \\therefore",
  "\\text{abc}",
  "\\operatorname{Hom}",
  "\\begin{matrix} a & b \\\\ c & d \\end{matrix}",
  "\\begin{pmatrix} a \\\\ b \\end{pmatrix}",
  "\\begin{cases} x & x > 0 \\\\ 0 & x \\le 0 \\end{cases}",
  "\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}",
  "\\xrightarrow{f}",
  "\\substack{a \\\\ b}",
  "\\cancel{x}",
  "\\color{red}{x}",
  "\\coloneqq",
  "\\mathclap{x}",
  "\\ce{H2O}",
  "\\bra{\\psi}",
];

describe("macro survey", () => {
  test("the usual commands draw", () => {
    const failed = samples.filter((source) => formulaDiagnosis(source) !== "ok");
    expect(failed).toEqual([]);
  });

  test("every macro in the base and ams tables is available", () => {
    const names = mappingFiles.flatMap((file) => namesIn(readFileSync(file, "utf8")));
    const rows = names.map(classify);
    const blocked = rows.filter((row) => row.status === "retry" || row.status === "missing");
    expect(names.length).toBeGreaterThan(600);
    expect(blocked).toEqual([]);
  });
});
