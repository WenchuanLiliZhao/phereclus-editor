/**
 * The metadata of one notebook, as a value and as the text of its file.
 * A date is a UTC instant written by `Date.prototype.toISOString`.
 */

import type { IsoInstant, NotebookMeta, NotebookPatch } from "../contract.ts";

function invalid(): never {
  throw new Error("Invalid notebook.");
}

function instant(now: Date): IsoInstant {
  return now.toISOString();
}

/** The metadata of a notebook created at `now`, with an empty title. */
export function newNotebook(now: Date): NotebookMeta {
  const stamp = instant(now);
  return { title: "", created: stamp, updated: stamp };
}

/**
 * Apply a patch and set `updated` to `now`.
 * A title is trimmed. A field the patch does not name is left as it is.
 */
export function applyNotebookPatch(
  meta: NotebookMeta,
  patch: NotebookPatch,
  now: Date,
): NotebookMeta {
  return {
    title: patch.title === undefined ? meta.title : patch.title.trim(),
    created: meta.created,
    updated: instant(now),
  };
}

/**
 * Read notebook metadata, or throw `Invalid notebook.` when the text is not an object
 * with string `title`, `created`, and `updated`.
 */
export function parseNotebook(text: string): NotebookMeta {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    invalid();
  }
  if (typeof parsed !== "object" || parsed === null) invalid();
  const record = parsed as { title?: unknown; created?: unknown; updated?: unknown };
  if (
    typeof record.title !== "string" ||
    typeof record.created !== "string" ||
    typeof record.updated !== "string"
  ) {
    invalid();
  }
  return {
    title: record.title,
    created: record.created,
    updated: record.updated,
  };
}

/** The text of a notebook file, with a trailing newline. */
export function formatNotebook(meta: NotebookMeta): string {
  return (
    JSON.stringify(
      {
        title: meta.title,
        created: meta.created,
        updated: meta.updated,
      },
      null,
      2,
    ) + "\n"
  );
}
