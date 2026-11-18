/**
 * The metadata of one notebook, as a value and as the text of its file.
 * A date is a UTC instant written by `Date.prototype.toISOString`.
 */

import type { IsoInstant, NotebookMeta, NotebookPatch } from "../contract.ts";
import { defaultNumbering, parseBookStyle, parseNumbering } from "../../src/numbering/index.ts";

function invalid(): never {
  throw new Error("Invalid notebook.");
}

function invalidNumbering(): never {
  throw new Error("Invalid numbering.");
}

function instant(now: Date): IsoInstant {
  return now.toISOString();
}

/** The metadata of a notebook created at `now`, with an empty title, the mathematics style, and the default numbering. */
export function newNotebook(now: Date): NotebookMeta {
  const stamp = instant(now);
  return {
    title: "",
    created: stamp,
    updated: stamp,
    style: "mathematics",
    numbering: defaultNumbering(),
  };
}

/**
 * Apply a patch and set `updated` to `now`.
 * A title is trimmed. A style is read by `parseBookStyle`.
 * A numbering that does not parse is `Invalid numbering.`
 * A field the patch does not name is left as it is.
 */
export function applyNotebookPatch(
  meta: NotebookMeta,
  patch: NotebookPatch,
  now: Date,
): NotebookMeta {
  let numbering = meta.numbering;
  if (patch.numbering !== undefined) {
    const parsed = parseNumbering(patch.numbering);
    if (parsed === null) invalidNumbering();
    numbering = parsed;
  }
  return {
    title: patch.title === undefined ? meta.title : patch.title.trim(),
    created: meta.created,
    updated: instant(now),
    style: patch.style === undefined ? meta.style : parseBookStyle(patch.style),
    numbering,
  };
}

/**
 * Read notebook metadata, or throw `Invalid notebook.` when the text is not an object
 * with string `title`, `created`, and `updated`.
 * A missing style, or a style this editor does not know, is mathematics.
 * A missing numbering, or a numbering that does not parse, is the default numbering.
 * An invalid numbering does not reject the notebook.
 */
export function parseNotebook(text: string): NotebookMeta {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    invalid();
  }
  if (typeof parsed !== "object" || parsed === null) invalid();
  const record = parsed as {
    title?: unknown;
    created?: unknown;
    updated?: unknown;
    style?: unknown;
    numbering?: unknown;
  };
  if (
    typeof record.title !== "string" ||
    typeof record.created !== "string" ||
    typeof record.updated !== "string"
  ) {
    invalid();
  }
  const numbering = parseNumbering(record.numbering);
  return {
    title: record.title,
    created: record.created,
    updated: record.updated,
    style: parseBookStyle(record.style),
    numbering: numbering === null ? defaultNumbering() : numbering,
  };
}

/**
 * The text of a notebook file, with a trailing newline.
 * The keys are title, created, updated, style, and numbering, in that order.
 */
export function formatNotebook(meta: NotebookMeta): string {
  return (
    JSON.stringify(
      {
        title: meta.title,
        created: meta.created,
        updated: meta.updated,
        style: meta.style,
        numbering: {
          enabled: meta.numbering.enabled,
          mainFrom: meta.numbering.mainFrom,
          appendixFrom: meta.numbering.appendixFrom,
          backFrom: meta.numbering.backFrom,
          join: meta.numbering.join,
          main: meta.numbering.main.map((rule) => ({
            format: rule.format,
            shownBelow: rule.shownBelow,
            restarts: rule.restarts,
          })),
          appendix: meta.numbering.appendix.map((rule) => ({
            format: rule.format,
            shownBelow: rule.shownBelow,
            restarts: rule.restarts,
          })),
          unnumbered: meta.numbering.unnumbered,
        },
      },
      null,
      2,
    ) + "\n"
  );
}
