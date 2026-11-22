/**
 * The cells a figure may be given.
 * The count begins at the minimum and advances by the step until the maximum.
 * A figure that stores no count keeps the width its form already has.
 */

export const FIGURE_CELLS_MIN = 6;
export const FIGURE_CELLS_MAX = 12;
export const FIGURE_CELLS_STEP = 1;

/** The cells of the reading. An image and a circle keep them when no width is stored. */
export const FIGURE_READING_CELLS = 9;

/** The cells of the sheet. A program keeps them when no width is stored. */
export const FIGURE_SHEET_CELLS = 12;

export type FigureForm = "image" | "program" | "builtin";

export function figureForm(value: unknown): FigureForm {
  if (value === "image" || value === "program") return value;
  return "builtin";
}

/** The stops a drag may land on, from the minimum through the maximum. */
export function figureCellStops(): number[] {
  const stops: number[] = [];
  if (!(FIGURE_CELLS_STEP > 0) || FIGURE_CELLS_MAX < FIGURE_CELLS_MIN) return stops;
  for (let cells = FIGURE_CELLS_MIN; cells <= FIGURE_CELLS_MAX; cells += FIGURE_CELLS_STEP) {
    stops.push(cells);
  }
  return stops;
}

export function isFigureCellStop(value: unknown): value is number {
  return typeof value === "number" && figureCellStops().includes(value);
}

export function implicitFigureCells(form: FigureForm): number {
  return form === "program" ? FIGURE_SHEET_CELLS : FIGURE_READING_CELLS;
}

/** The count to store. The count a form already takes is omitted, and so is a count that is not a stop. */
export function widthToStore(form: FigureForm, cells: number): number | null {
  if (!isFigureCellStop(cells) || cells === implicitFigureCells(form)) return null;
  return cells;
}

/** The width of `cells` cells, in the lengths of the sheet. */
export function figureWidthCss(cells: number): string {
  return `calc(${cells} * (var(--article-col) + var(--article-gap)) - var(--article-gap))`;
}

/** The width of `cells` cells, in the same pixels `col` and `gap` were measured in. */
export function figureWidthPx(cells: number, col: number, gap: number): number {
  return cells * (col + gap) - gap;
}

/** The cell count a distance of `px` from the left edge names, before it snaps. */
export function rawFigureCells(px: number, col: number, gap: number): number {
  const span = col + gap;
  if (!(span > 0)) return Number.NaN;
  return (px + gap) / span;
}

/**
 * The stop nearest `raw`.
 * When `raw` is equally far from two stops, the stop already shown stays.
 * A count that is not a stop stays while it is still between those two.
 */
export function snapFigureCells(raw: number, current: number): number {
  if (!Number.isFinite(raw)) return current;
  const stops = figureCellStops();
  if (stops.length === 0) return current;
  let bestDist = Number.POSITIVE_INFINITY;
  const tied: number[] = [];
  for (const stop of stops) {
    const dist = Math.abs(raw - stop);
    if (dist < bestDist - 1e-6) {
      bestDist = dist;
      tied.length = 0;
      tied.push(stop);
    } else if (dist <= bestDist + 1e-6) {
      tied.push(stop);
    }
  }
  if (tied.includes(current)) return current;
  const low = tied[0] ?? current;
  const high = tied[tied.length - 1] ?? current;
  if (tied.length > 1 && current > low && current < high) return current;
  return low;
}
