import { describe, expect, test } from "vitest";
import { blockSpecs } from "./registry.ts";

describe("blocks", () => {
  test("registers no kind yet", () => {
    expect(blockSpecs().map((spec) => spec.name)).toEqual([]);
  });
});
