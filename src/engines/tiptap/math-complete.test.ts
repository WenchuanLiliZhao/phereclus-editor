/**
 * The suggestion list of a formula, and the pairs it writes.
 */

import { describe, expect, test } from "vitest";
import { formulaCatalog } from "./math-face.ts";
import {
  applySuggestion,
  closingPair,
  commandPool,
  environmentPool,
  overtypeCloser,
  pairBackspace,
  stemAt,
  suggestions,
  type Suggestion,
} from "./math-complete.ts";

const frac: Suggestion = { name: "frac", arguments: 0, detail: "", custom: false };
const own: Suggestion = { name: "class", arguments: 1, detail: "A class.", custom: true };

describe("stemAt", () => {
  test("reads the command and the environment name around the caret", () => {
    expect(stemAt("\\fr", 3)).toEqual({ kind: "command", from: 0, to: 3, prefix: "fr" });
    expect(stemAt("a + \\frac", 9)).toMatchObject({ kind: "command", prefix: "frac" });
    expect(stemAt("\\\\frac", 6)).toBeNull();
    expect(stemAt("\\begin{ma", 9)).toEqual({ kind: "environment", from: 7, to: 9, prefix: "ma", begin: true });
    expect(stemAt("\\end{ma", 7)).toMatchObject({ kind: "environment", begin: false, prefix: "ma" });
    expect(stemAt("x", 1)).toBeNull();
  });
});

describe("suggestions", () => {
  test("prefers a prefix, and a folder macro over a command of the face", () => {
    const pool = commandPool(
      [{ name: "frac" }, { name: "class" }, { name: "forall" }],
      [{ name: "class", arguments: 1, description: "A class." }],
    );
    expect(suggestions("fr", pool).map((item) => item.name)).toEqual(["frac"]);
    expect(suggestions("cl", pool)[0]).toMatchObject({ name: "class", custom: true, arguments: 1 });
    expect(suggestions("f", pool).map((item) => item.name)).toEqual(["frac", "forall"]);
  });

  test("offers the environments of the face", () => {
    const pool = environmentPool([{ name: "matrix" }, { name: "cases" }]);
    expect(suggestions("ma", pool).map((item) => item.name)).toEqual(["matrix"]);
  });
});

describe("applySuggestion", () => {
  test("writes a command, and leaves the caret in the first argument of a macro", () => {
    expect(applySuggestion("\\fr", stemAt("\\fr", 3)!, frac)).toEqual({ source: "\\frac", caret: 5 });
    const stem = stemAt("\\cl", 3)!;
    expect(applySuggestion("\\cl", stem, own)).toEqual({ source: "\\class{}", caret: 7 });
  });

  test("writes an environment and its end", () => {
    const stem = stemAt("\\begin{ma", 9)!;
    expect(applySuggestion("\\begin{ma", stem, { name: "matrix", arguments: 0, detail: "", custom: false })).toEqual({
      source: "\\begin{matrix}\n\n\\end{matrix}",
      caret: 15,
    });
  });

  test("does not write a second end", () => {
    const source = "\\begin{ma}\\end{matrix}";
    const stem = stemAt(source, 9)!;
    expect(applySuggestion(source, stem, { name: "matrix", arguments: 0, detail: "", custom: false }).source).toBe(
      "\\begin{matrix}\\end{matrix}",
    );
  });
});

describe("pairs", () => {
  test("wraps, steps over a closer, and removes an empty pair", () => {
    expect(closingPair("a", 1, 1, "{")).toEqual({ source: "a{}", caret: 2 });
    expect(closingPair("ax", 1, 2, "(")).toEqual({ source: "a(x)", caret: 3 });
    expect(overtypeCloser("a{}", 2, 2, "}")).toEqual({ source: "a{}", caret: 3 });
    expect(overtypeCloser("a{}", 2, 2, ")")).toBeNull();
    expect(pairBackspace("a()", 2, 2)).toEqual({ source: "a", caret: 1 });
    expect(pairBackspace("a(x)", 3, 3)).toBeNull();
  });
});

describe("formulaCatalog", () => {
  test("knows a command and an environment of the loaded packages", () => {
    const catalog = formulaCatalog();
    expect(catalog.commands.some((item) => item.name === "frac")).toBe(true);
    expect(catalog.environments.some((item) => item.name === "matrix")).toBe(true);
  });
});
