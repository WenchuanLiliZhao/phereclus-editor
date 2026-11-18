import { describe, expect, test } from "vitest";
import { blockSpecs } from "./registry.ts";

describe("blocks", () => {
  test("registers the statement kind", () => {
    expect(blockSpecs().map((spec) => spec.name)).toEqual(["statement"]);
  });
});
