/**
 * The introduction of one notebook.
 * It is `intro.json` beside `notebook.json`. A missing file is an empty
 * document, and reading it does not create the file. Writing it stores the
 * document and refreshes the notebook's updated instant.
 */

import { randomBytes } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  INTRO_FILE,
  NOTEBOOK_FILE,
  type BodyFile,
  type NotebookMeta,
  type NotebookSummary,
} from "../contract.ts";
import { formatBody, newBody, parseBodyFile, readBodyValue } from "./body.ts";
import { applyNotebookPatch, formatNotebook, parseNotebook } from "./notebook.ts";
import { resolveNotebook } from "./notebook-store.ts";

function unknownNotebook(): never {
  throw new Error("Unknown notebook.");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function writeAtomic(path: string, text: string): Promise<void> {
  const temporary = `${path}.tmp-${randomBytes(8).toString("hex")}`;
  await writeFile(temporary, text, "utf8");
  await rename(temporary, path);
}

async function readNotebook(directory: string): Promise<NotebookMeta> {
  try {
    return parseNotebook(await readFile(join(directory, NOTEBOOK_FILE), "utf8"));
  } catch {
    unknownNotebook();
  }
}

/** The introduction of one notebook. A missing file is an empty document and is not created. */
export async function readIntro(root: string, notebookId: string): Promise<BodyFile> {
  const directory = await resolveNotebook(root, notebookId);
  try {
    return parseBodyFile(await readFile(join(directory, INTRO_FILE), "utf8"));
  } catch (error) {
    if (isEnoent(error)) return newBody();
    throw error;
  }
}

/**
 * Replace the introduction and mark the notebook updated.
 * The title, the style, the numbering, and the statement settings are left as they are.
 * A document this editor cannot store is refused, and a notebook that cannot be parsed is `Unknown notebook.`
 */
export async function writeIntro(
  root: string,
  notebookId: string,
  body: BodyFile,
  now: Date,
): Promise<NotebookSummary> {
  const stored = readBodyValue(body);
  const directory = await resolveNotebook(root, notebookId);
  const next = applyNotebookPatch(await readNotebook(directory), {}, now);
  await writeAtomic(join(directory, INTRO_FILE), formatBody(stored));
  await writeAtomic(join(directory, NOTEBOOK_FILE), formatNotebook(next));
  return {
    id: notebookId,
    title: next.title,
    created: next.created,
    updated: next.updated,
    style: next.style,
    numbering: next.numbering,
    statements: next.statements,
    notation: next.notation,
  };
}
