import { describe, expect, test } from "vitest";
import { mergeChildren } from "./order.ts";

describe("mergeChildren", () => {
  test("sorts present ids in code-unit order when nothing was recorded", () => {
    expect(mergeChildren(null, ["a", "B"])).toEqual(["B", "a"]);
    expect(mergeChildren(null, ["b", "a"])).toEqual(["a", "b"]);
  });

  test("keeps recorded order and appends ids that were not recorded", () => {
    expect(mergeChildren(["c", "a", "c", "gone"], ["b", "c", "a"])).toEqual(["c", "a", "b"]);
  });
});
