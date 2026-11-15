import { describe, expect, test } from "vitest";
import { figureNames } from "../blocks/figure/sources.ts";
import { registerFixtureFigures } from "./figures.ts";

describe("fixture figures", () => {
  test("registers the handwritten figure", () => {
    registerFixtureFigures();
    expect(figureNames()).toContain("temperature-field");
  });
});
