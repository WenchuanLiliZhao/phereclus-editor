import { describe, expect, test } from "vitest";
import { texTokens } from "./tex-source.ts";

describe("TeX source", () => {
  test("marks a command, a brace, a number, and a comment", () => {
    expect(texTokens("\\frac{1}{2} % note")).toEqual([
      { kind: "command", text: "\\frac" },
      { kind: "brace", text: "{" },
      { kind: "number", text: "1" },
      { kind: "brace", text: "}" },
      { kind: "brace", text: "{" },
      { kind: "number", text: "2" },
      { kind: "brace", text: "}" },
      { kind: "text", text: " " },
      { kind: "comment", text: "% note" },
    ]);
  });
});
