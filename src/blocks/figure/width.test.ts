/**
 * The stops a figure's width may take, and the count a drag lands on.
 */

import { describe, expect, test } from "vitest";
import {
  FIGURE_CELLS_MAX,
  FIGURE_CELLS_MIN,
  FIGURE_CELLS_STEP,
  FIGURE_READING_CELLS,
  FIGURE_SHEET_CELLS,
  figureCellStops,
  figureWidthCss,
  figureWidthPx,
  implicitFigureCells,
  isFigureCellStop,
  rawFigureCells,
  snapFigureCells,
  widthToStore,
} from "./width.ts";

describe("figure cells", () => {
  test("the stops run from the minimum to the maximum by the step", () => {
    const stops = figureCellStops();
    expect(stops[0]).toBe(FIGURE_CELLS_MIN);
    expect(stops[stops.length - 1]).toBe(FIGURE_CELLS_MAX);
    for (let index = 1; index < stops.length; index += 1) {
      expect(stops[index]! - stops[index - 1]!).toBe(FIGURE_CELLS_STEP);
    }
    expect(stops).toHaveLength(Math.floor((FIGURE_CELLS_MAX - FIGURE_CELLS_MIN) / FIGURE_CELLS_STEP) + 1);
    expect(isFigureCellStop(FIGURE_CELLS_MIN)).toBe(true);
    expect(isFigureCellStop(FIGURE_CELLS_MAX)).toBe(true);
    expect(isFigureCellStop(FIGURE_CELLS_MIN - FIGURE_CELLS_STEP)).toBe(false);
    expect(isFigureCellStop(FIGURE_READING_CELLS)).toBe(stops.includes(FIGURE_READING_CELLS));
  });

  test("a count the form already takes is not stored", () => {
    expect(implicitFigureCells("program")).toBe(FIGURE_SHEET_CELLS);
    expect(implicitFigureCells("image")).toBe(FIGURE_READING_CELLS);
    expect(implicitFigureCells("builtin")).toBe(FIGURE_READING_CELLS);
    expect(widthToStore("image", FIGURE_READING_CELLS)).toBeNull();
    expect(widthToStore("program", FIGURE_SHEET_CELLS)).toBeNull();
    expect(widthToStore("image", FIGURE_SHEET_CELLS)).toBe(FIGURE_SHEET_CELLS);
    expect(widthToStore("program", FIGURE_CELLS_MIN)).toBe(FIGURE_CELLS_MIN);
    expect(widthToStore("builtin", FIGURE_CELLS_MIN - FIGURE_CELLS_STEP)).toBeNull();
  });

  test("the pointer snaps to the nearest stop, and a midpoint keeps the count already shown", () => {
    const low = FIGURE_CELLS_MIN;
    const high = FIGURE_CELLS_MIN + FIGURE_CELLS_STEP;
    const mid = (low + high) / 2;
    expect(snapFigureCells(mid, mid)).toBe(mid);
    expect(snapFigureCells(mid, low)).toBe(low);
    expect(snapFigureCells(mid, high)).toBe(high);
    expect(snapFigureCells(mid + 0.2, mid)).toBe(high);
    expect(snapFigureCells(mid - 0.2, mid)).toBe(low);
    expect(snapFigureCells(FIGURE_CELLS_MAX + 4, low)).toBe(FIGURE_CELLS_MAX);
    expect(snapFigureCells(FIGURE_CELLS_MIN - 4, high)).toBe(FIGURE_CELLS_MIN);
    expect(snapFigureCells(Number.NaN, low)).toBe(low);
  });

  test("a cell count and its pixel width name the same place", () => {
    const col = 50;
    const gap = 10;
    const cells = FIGURE_CELLS_MIN + FIGURE_CELLS_STEP;
    expect(rawFigureCells(figureWidthPx(cells, col, gap), col, gap)).toBeCloseTo(cells);
    expect(figureWidthCss(cells)).toBe(
      `calc(${cells} * (var(--article-col) + var(--article-gap)) - var(--article-gap))`,
    );
  });
});
