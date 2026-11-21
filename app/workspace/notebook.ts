/**
 * The metadata of one notebook, as a value and as the text of its file.
 * A date is a UTC instant written by `Date.prototype.toISOString`.
 */

import type { IsoInstant, NotebookMeta, NotebookPatch } from "../contract.ts";
import type { StatementCounter } from "../../src/numbering/index.ts";
import {
  defaultNumbering,
  defaultStatementNumbering,
  legacyOwn,
  parseBookStyle,
  parseNumbering,
  parseStatementNumbering,
} from "../../src/numbering/index.ts";
import { formatListLabels } from "../../src/notation/lists.ts";
import { defaultNotation, parseNotation } from "../../src/notation/notation.ts";

function invalid(): never {
  throw new Error("Invalid notebook.");
}

function invalidNumbering(): never {
  throw new Error("Invalid numbering.");
}

function invalidStatements(): never {
  throw new Error("Invalid statements.");
}

function invalidNotation(): never {
  throw new Error("Invalid notation.");
}

function formatCounter(counter: StatementCounter): { relation: string; with?: string } {
  if (counter.relation === "share") return { relation: "share", with: counter.with };
  return { relation: counter.relation };
}

function instant(now: Date): IsoInstant {
  return now.toISOString();
}

/** The metadata of a notebook created at `now`, with an empty title, the mathematics style, the default numbering, and the default statement settings. */
export function newNotebook(now: Date): NotebookMeta {
  const stamp = instant(now);
  return {
    title: "",
    created: stamp,
    updated: stamp,
    style: "mathematics",
    numbering: defaultNumbering(),
    statements: defaultStatementNumbering(),
    notation: defaultNotation(),
  };
}

/**
 * Apply a patch and set `updated` to `now`.
 * A title is trimmed. A style is read by `parseBookStyle`.
 * A numbering that does not parse is `Invalid numbering.`
 * A statements value that does not parse is `Invalid statements.`
 * Numbering is checked first.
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
  let statements = meta.statements;
  if (patch.statements !== undefined) {
    const parsed = parseStatementNumbering(patch.statements);
    if (parsed === null) invalidStatements();
    statements = parsed;
  }
  let notation = meta.notation;
  if (patch.notation !== undefined) {
    const parsed = parseNotation(patch.notation);
    if (parsed === null) invalidNotation();
    notation = parsed;
  }
  return {
    title: patch.title === undefined ? meta.title : patch.title.trim(),
    created: meta.created,
    updated: instant(now),
    style: patch.style === undefined ? meta.style : parseBookStyle(patch.style),
    numbering,
    statements,
    notation,
  };
}

/**
 * Read notebook metadata, or throw `Invalid notebook.` when the text is not an object
 * with string `title`, `created`, and `updated`.
 * A missing style, or a style this editor does not know, is mathematics.
 * A missing numbering, or a numbering that does not parse, is the default numbering.
 * A missing statements value, or one that does not parse, is the default statement numbering.
 * An invalid numbering does not reject the notebook, and neither does an invalid statements value.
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
    statements?: unknown;
    notation?: unknown;
  };
  if (
    typeof record.title !== "string" ||
    typeof record.created !== "string" ||
    typeof record.updated !== "string"
  ) {
    invalid();
  }
  const numbering = parseNumbering(record.numbering);
  const statements = parseStatementNumbering(record.statements);
  const notation =
    record.notation === undefined ? defaultNotation() : parseNotation(record.notation, legacyOwn(record.statements));
  return {
    title: record.title,
    created: record.created,
    updated: record.updated,
    style: parseBookStyle(record.style),
    numbering: numbering === null ? defaultNumbering() : numbering,
    statements: statements === null ? defaultStatementNumbering() : statements,
    notation: notation === null ? defaultNotation() : notation,
  };
}

/**
 * The text of a notebook file, with a trailing newline.
 * The keys are title, created, updated, style, numbering, statements, and notation, in that order.
 * `statements` and `notation` stay on the file so a later stage can decide how a notebook
 * replaces the folder settings. This stage does not apply them.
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
        statements: {
          theorem: formatCounter(meta.statements.theorem),
          definition: formatCounter(meta.statements.definition),
          lemma: formatCounter(meta.statements.lemma),
          axiom: formatCounter(meta.statements.axiom),
        },
        notation: {
          words: {
            theorem: meta.notation.words.theorem,
            definition: meta.notation.words.definition,
            lemma: meta.notation.words.lemma,
            axiom: meta.notation.words.axiom,
          },
          environments: meta.notation.environments.map((item) => ({
            id: item.id,
            label: item.label,
            description: item.description,
            counter: formatCounter(item.counter),
          })),
          forms: meta.notation.forms.map((item) => ({
            id: item.id,
            label: item.label,
            description: item.description,
          })),
          macros: meta.notation.macros.map((item) => ({
            name: item.name,
            arguments: item.arguments,
            definition: item.definition,
            description: item.description,
          })),
          lists: formatListLabels(meta.notation.lists),
        },
      },
      null,
      2,
    ) + "\n"
  );
}
