import type { EngineAdapter, SampleRef, SampleScore } from "./types.ts";
import { editStaysInside, changedLineNumbers } from "./line-diff.ts";
import { topLevelRanges } from "./judge.ts";

const EDIT_MARK = "@@";

function uniqueSorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

/**
 * Score one sample.
 * local-edit inserts `@@` at the first, middle, and last top-level blocks
 * and requires every changed line to stay inside that block's original span.
 * When the adapter's block count disagrees with the judge, local-edit is skipped.
 */
export async function scoreSample<D>(
  adapter: EngineAdapter<D>,
  sample: SampleRef,
): Promise<SampleScore> {
  const failures: string[] = [];
  let loaded: D;
  try {
    loaded = await adapter.load(sample.text);
  } catch (error) {
    return {
      sampleId: sample.id,
      identity: false,
      structure: false,
      localEdit: null,
      failures: [`load threw: ${errorName(error)}`],
    };
  }

  let serialized: string;
  try {
    serialized = await adapter.serialize(loaded);
  } catch (error) {
    adapter.release?.(loaded);
    return {
      sampleId: sample.id,
      identity: false,
      structure: false,
      localEdit: null,
      failures: [`serialize threw: ${errorName(error)}`],
    };
  }

  const identity = serialized === sample.text;
  if (!identity) {
    const lines = changedLineNumbers(sample.text, serialized);
    failures.push(`identity mismatch at lines ${lines.join(",") || "(none)"}`);
  }

  const judged = topLevelRanges(sample.text);
  let count = -1;
  try {
    count = adapter.topLevelCount(loaded);
  } catch (error) {
    failures.push(`topLevelCount threw: ${errorName(error)}`);
  }
  const structure = count === judged.length;
  if (!structure) {
    failures.push(`structure: adapter ${count}, judge ${judged.length}`);
    adapter.release?.(loaded);
    return {
      sampleId: sample.id,
      identity,
      structure: false,
      localEdit: null,
      failures,
    };
  }

  if (judged.length === 0) {
    adapter.release?.(loaded);
    return {
      sampleId: sample.id,
      identity,
      structure,
      localEdit: true,
      failures,
    };
  }

  const indexes = uniqueSorted([
    0,
    Math.floor((judged.length - 1) / 2),
    judged.length - 1,
  ]);
  let localEdit = true;
  const editedDocs: D[] = [];
  for (const index of indexes) {
    let edited: D;
    try {
      edited = await adapter.insertAtBlock(loaded, index, EDIT_MARK);
    } catch (error) {
      localEdit = false;
      failures.push(`insert block ${index} threw: ${errorName(error)}`);
      continue;
    }
    editedDocs.push(edited);
    let next: string;
    try {
      next = await adapter.serialize(edited);
    } catch (error) {
      localEdit = false;
      failures.push(`serialize after insert ${index} threw: ${errorName(error)}`);
      continue;
    }
    const range = judged[index];
    if (!range) continue;
    if (!editStaysInside(sample.text, next, range.startLine, range.endLine)) {
      localEdit = false;
      const lines = changedLineNumbers(sample.text, next);
      failures.push(
        `local-edit block ${index} changed lines ${lines.join(",") || "(none)"} outside ${range.startLine}-${range.endLine}`,
      );
    }
  }

  adapter.release?.(loaded);
  for (const edited of editedDocs) adapter.release?.(edited);
  return {
    sampleId: sample.id,
    identity,
    structure,
    localEdit,
    failures,
  };
}

function errorName(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.replace(/\s+/g, " ").slice(0, 160);
    return message || error.name;
  }
  return "unknown";
}
