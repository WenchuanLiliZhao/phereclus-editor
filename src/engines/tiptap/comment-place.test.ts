/**
 * The packing of notes beside the reading.
 * A later note keeps its gap, a chosen note returns to its line, and no note
 * stands above the column.
 */

import { describe, expect, test } from "vitest";
import { placeComments, type CommentPlaceItem } from "./comment-place.ts";

const gaps = { same: 8, different: 20 };

function tops(items: readonly CommentPlaceItem[], chosen: string | null = null) {
  const placed = placeComments(items, gaps, chosen);
  return Object.fromEntries(placed.map((item) => [item.key, item.top]));
}

describe("comment placement", () => {
  test("a later note is pushed down, and the gap follows the block", () => {
    const placed = tops([
      { key: "a", ideal: 0, height: 30, group: "1", depth: 1, index: 0 },
      { key: "b", ideal: 10, height: 20, group: "1", depth: 1, index: 1 },
      { key: "c", ideal: 12, height: 20, group: "2", depth: 1, index: 0 },
    ]);
    expect(placed.a).toBe(0);
    expect(placed.b).toBe(38);
    expect(placed.c).toBe(78);
  });

  test("notes that share a line follow the outer block, then the index", () => {
    const placed = tops([
      { key: "inner", ideal: 0, height: 10, group: "inner", depth: 2, index: 0 },
      { key: "second", ideal: 0, height: 10, group: "outer", depth: 1, index: 1 },
      { key: "outer", ideal: 0, height: 10, group: "outer", depth: 1, index: 0 },
    ]);
    expect(placed.outer).toBe(0);
    expect(placed.second).toBe(18);
    expect(placed.inner).toBe(48);
  });

  test("a chosen note returns to its line and the note above rises", () => {
    const items: CommentPlaceItem[] = [
      { key: "a", ideal: 40, height: 30, group: "a", depth: 1, index: 0 },
      { key: "b", ideal: 50, height: 40, group: "b", depth: 1, index: 0 },
      { key: "c", ideal: 200, height: 20, group: "c", depth: 1, index: 0 },
    ];
    const packed = tops(items);
    const chosen = tops(items, "b");
    expect(packed.b).toBe(90);
    expect(chosen.b).toBe(50);
    expect(chosen.a).toBe(0);
    expect(chosen.a).toBeLessThan(packed.a ?? 0);
    expect(chosen.c).toBe(200);
    expect((chosen.c ?? 0) >= (chosen.b ?? 0) + 40 + gaps.different).toBe(true);
  });

  test("a note that would rise above the column brings every note down", () => {
    const items: CommentPlaceItem[] = [
      { key: "a", ideal: 0, height: 40, group: "a", depth: 1, index: 0 },
      { key: "b", ideal: 10, height: 30, group: "a", depth: 1, index: 1 },
      { key: "c", ideal: 100, height: 20, group: "c", depth: 1, index: 0 },
    ];
    const packed = tops(items);
    const chosen = tops(items, "b");
    expect(packed.c).toBe(100);
    for (const top of Object.values(chosen)) expect(top).toBeGreaterThanOrEqual(0);
    expect(chosen.c).toBe(100);
    const order = ["a", "b", "c"] as const;
    for (let index = 1; index < order.length; index += 1) {
      const previous = order[index - 1] ?? "a";
      const current = order[index] ?? "a";
      const gap = previous === "b" && current === "c" ? gaps.different : gaps.same;
      const height = items.find((item) => item.key === previous)?.height ?? 0;
      expect((chosen[current] ?? 0) >= (chosen[previous] ?? 0) + height + gap - 0.5).toBe(true);
    }
  });

  test("a follower whose line lies inside the chosen note stands just after it", () => {
    const placed = tops(
      [
        { key: "above", ideal: 100, height: 30, group: "above", depth: 1, index: 0 },
        { key: "chosen", ideal: 110, height: 200, group: "chosen", depth: 1, index: 0 },
        { key: "inside", ideal: 120, height: 20, group: "inside", depth: 1, index: 0 },
        { key: "same", ideal: 130, height: 20, group: "inside", depth: 1, index: 1 },
      ],
      "chosen",
    );
    expect(placed.chosen).toBe(110);
    expect(placed.inside).toBe(110 + 200 + gaps.different);
    expect(placed.same).toBe((placed.inside ?? 0) + 20 + gaps.same);
  });

  test("a follower whose line is far below stays on that line", () => {
    const placed = tops(
      [
        { key: "above", ideal: 0, height: 50, group: "above", depth: 1, index: 0 },
        { key: "chosen", ideal: 10, height: 80, group: "chosen", depth: 1, index: 0 },
        { key: "far", ideal: 500, height: 20, group: "far", depth: 1, index: 0 },
      ],
      "chosen",
    );
    expect(placed.far).toBe(500);
  });
});
