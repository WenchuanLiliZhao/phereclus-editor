import { describe, expect, test } from "vitest";
import { editStaysInside, changedLineNumbers } from "./line-diff.ts";
import { topLevelRanges } from "./judge.ts";
import { identityAdapter } from "./adapters/identity.ts";

describe("topLevelRanges", () => {
  test("blank line between paragraphs is in neither block", () => {
    const source = "Alpha\n\nBeta\n";
    const ranges = topLevelRanges(source);
    expect(ranges.map((range) => [range.startLine, range.endLine])).toEqual([
      [1, 1],
      [3, 3],
    ]);
    expect(source.slice(ranges[0]!.startOffset, ranges[0]!.endOffset)).toBe("Alpha");
    expect(source.slice(ranges[1]!.startOffset, ranges[1]!.endOffset)).toBe("Beta");
  });

  test("a setext heading is one block covering both lines", () => {
    const source = "Field notes\n===\n";
    const ranges = topLevelRanges(source);
    expect(ranges).toHaveLength(1);
    expect(ranges[0]).toMatchObject({ startLine: 1, endLine: 2 });
  });

  test("a star list is one top-level block", () => {
    const source = "* One\n* Two\n";
    expect(topLevelRanges(source)).toHaveLength(1);
  });
});

describe("local edit lines", () => {
  test("inserting inside the second paragraph does not mark the first", async () => {
    const source = "Alpha\n\nBeta\n";
    const ranges = topLevelRanges(source);
    const loaded = await identityAdapter.load(source);
    const next = await identityAdapter.insertAtBlock(loaded, 1, "@@");
    expect(next).toBe("Alpha\n\n@@Beta\n");
    expect(changedLineNumbers(source, next)).toEqual([3, 3]);
    expect(editStaysInside(source, next, ranges[1]!.startLine, ranges[1]!.endLine)).toBe(true);
    expect(editStaysInside(source, next, ranges[0]!.startLine, ranges[0]!.endLine)).toBe(false);
  });
});
