import { describe, expect, test } from "vitest";
import { blockSpecs } from "./registry.ts";

describe("blocks", () => {
  test("registers each block kind", () => {
    expect(blockSpecs().map((spec) => spec.name)).toEqual(["environment", "statement", "pageRef", "figure", "qed"]);
  });
});
