/**
 * The templates a list mark is spelled from.
 */

import { describe, expect, test } from "vitest";
import {
  bindListLabels,
  defaultListLabels,
  listLabelVersion,
  parenLabel,
  parseLabel,
  parseListLabels,
  romanValue,
  spellLabel,
} from "./lists.ts";

describe("spellLabel", () => {
  test("spells a counter, and keeps the letters around a digit", () => {
    expect(spellLabel("(i)", 1)).toBe("(i)");
    expect(spellLabel("(i)", 2)).toBe("(ii)");
    expect(spellLabel("(i)", 4)).toBe("(iv)");
    expect(spellLabel("a", 2)).toBe("b");
    expect(spellLabel("A.", 3)).toBe("C.");
    expect(spellLabel("P1.", 1)).toBe("P1.");
    expect(spellLabel("P1.", 10)).toBe("P10.");
    expect(spellLabel("A1", 2)).toBe("A2");
    expect(spellLabel("I1", 3)).toBe("I3");
    expect(spellLabel("a1.", 4)).toBe("a4.");
    expect(spellLabel("Claim 1.", 2)).toBe("Claim 2.");
    expect(spellLabel("{1}a", 2)).toBe("1b");
    expect(spellLabel("{Claim} 1.", 5)).toBe("Claim 5.");
  });

  test("treats an enumitem counter as the counter and the rest as literal", () => {
    expect(spellLabel("\\roman*.", 3)).toBe("iii.");
    expect(spellLabel("(\\Roman*)", 4)).toBe("(IV)");
    expect(spellLabel("P\\arabic*.", 2)).toBe("P2.");
    expect(spellLabel("\\alph*", 27)).toBe("aa");
    expect(spellLabel("\\Alph*", 26)).toBe("Z");
  });

  test("repeats a template that names no counter, and leaves a roman past its range in digits", () => {
    expect(spellLabel("Note", 1)).toBe("Note");
    expect(spellLabel("Note", 4)).toBe("Note");
    expect(spellLabel("i.", 4000)).toBe("4000.");
    expect(spellLabel("i.", 0)).toBe("0.");
    expect(parseLabel("P1.").parts.map((part) => part.kind)).toEqual(["text", "counter", "text"]);
  });
});

describe("romanValue", () => {
  test("reads a canonical numeral and rejects one that is not", () => {
    expect(romanValue("i")).toBe(1);
    expect(romanValue("iv")).toBe(4);
    expect(romanValue("XL")).toBe(40);
    expect(romanValue("iiii")).toBeNull();
    expect(romanValue("abc")).toBeNull();
  });
});

describe("parenLabel", () => {
  test("names a roman template or an alphabetic template", () => {
    expect(parenLabel("i")).toEqual({ template: "(i)", start: 1 });
    expect(parenLabel("ii")).toEqual({ template: "(i)", start: 2 });
    expect(parenLabel("I")).toEqual({ template: "(I)", start: 1 });
    expect(parenLabel("a")).toEqual({ template: "(a)", start: 1 });
    expect(parenLabel("B")).toEqual({ template: "(A)", start: 2 });
    expect(parenLabel("c")).toEqual({ template: "(a)", start: 3 });
    expect(parenLabel("xl")).toEqual({ template: "(i)", start: 40 });
    expect(parenLabel("abc")).toBeNull();
  });
});

describe("parseListLabels", () => {
  test("fills a missing or unusable level from the default", () => {
    expect(parseListLabels(undefined)).toEqual(defaultListLabels());
    const parsed = parseListLabels({
      enumerate: [{ label: "P1.", font: "bold" }, { label: " " }, { font: "italic" }],
      itemize: ["*", ""],
    });
    expect(parsed.enumerate[0]).toEqual({ label: "P1.", font: "bold" });
    expect(parsed.enumerate[1]).toEqual({ label: "(a)", font: null });
    expect(parsed.enumerate[2]).toEqual({ label: "i.", font: null });
    expect(parsed.enumerate[3]).toEqual({ label: "A.", font: null });
    expect(parsed).not.toHaveProperty("itemize");
  });

  test("keeps a level past the four a book defines", () => {
    const parsed = parseListLabels({
      enumerate: [
        { label: "1." },
        { label: "(a)" },
        { label: "i." },
        { label: "A." },
        { label: "(1)", font: "upright" },
      ],
    });
    expect(parsed.enumerate[4]).toEqual({ label: "(1)", font: "upright" });
  });
});

describe("bindListLabels", () => {
  test("leaves the version where it is when the labels have not changed", () => {
    const before = listLabelVersion();
    bindListLabels(defaultListLabels());
    bindListLabels(defaultListLabels());
    expect(listLabelVersion()).toBe(before);
    bindListLabels({
      enumerate: [{ label: "P1.", font: null }, ...defaultListLabels().enumerate.slice(1)],
    });
    expect(listLabelVersion()).toBe(before + 1);
    bindListLabels(defaultListLabels());
  });
});
