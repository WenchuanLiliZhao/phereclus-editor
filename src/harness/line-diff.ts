import { diffLines } from "diff";

/**
 * 1-based line numbers touched by a line diff.
 * Removed lines are numbered in the original; added lines are numbered in the result.
 * A one-line substitution therefore reports the same number twice, once for each side.
 */
export function changedLineNumbers(before: string, after: string): number[] {
  const parts = diffLines(before, after);
  const lines: number[] = [];
  let oldLine = 1;
  let newLine = 1;
  for (const part of parts) {
    const count = part.count ?? 0;
    if (part.added) {
      for (let i = 0; i < count; i += 1) lines.push(newLine + i);
      newLine += count;
    } else if (part.removed) {
      for (let i = 0; i < count; i += 1) lines.push(oldLine + i);
      oldLine += count;
    } else {
      oldLine += count;
      newLine += count;
    }
  }
  return lines;
}

export function editStaysInside(
  before: string,
  after: string,
  startLine: number,
  endLine: number,
): boolean {
  return changedLineNumbers(before, after).every(
    (line) => line >= startLine && line <= endLine,
  );
}
