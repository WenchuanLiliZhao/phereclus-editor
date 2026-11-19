/**
 * Read and write the notebooks of an opened folder.
 * A notebook is a real directory at the root whose name is an entity id and
 * which holds a regular `notebook.json`. A symbolic link is skipped and not
 * followed. A folder of pages with no notebook file has no notebooks.
 */

import { randomBytes } from "node:crypto";
import { lstat, mkdir, readdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import { defaultNumbering, defaultStatementNumbering } from "../../src/numbering/index.ts";
import { defaultNotation } from "../../src/notation/notation.ts";
import {
  NOTEBOOK_FILE,
  type NotebookMeta,
  type NotebookPatch,
  type NotebookSummary,
} from "../contract.ts";
import { allocateEntityId } from "./identity.ts";
import { type TrashItem } from "./node-store.ts";
import { applyNotebookPatch, formatNotebook, newNotebook, parseNotebook } from "./notebook.ts";

function unknownNotebook(): never {
  throw new Error("Unknown notebook.");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

function assertInsideRoot(root: string, target: string): void {
  const fromRoot = relative(root, target);
  if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) unknownNotebook();
}

async function hasRegularFile(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return info.isFile();
  } catch (error) {
    if (isEnoent(error)) return false;
    throw error;
  }
}

async function writeAtomic(path: string, text: string): Promise<void> {
  const temporary = `${path}.tmp-${randomBytes(8).toString("hex")}`;
  await writeFile(temporary, text, "utf8");
  await rename(temporary, path);
}

async function takenIds(root: string): Promise<Set<string>> {
  const entries = await readdir(root, { withFileTypes: true });
  const taken = new Set<string>();
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    if (ENTITY_ID_PATTERN.test(entry.name)) taken.add(entry.name);
  }
  return taken;
}

function unread(id: string): NotebookSummary {
  return {
    id,
    title: "",
    created: "",
    updated: "",
    style: "mathematics",
    numbering: defaultNumbering(),
    statements: defaultStatementNumbering(),
    notation: defaultNotation(),
  };
}

async function readSummary(directory: string, id: string): Promise<NotebookSummary> {
  try {
    const meta = parseNotebook(await readFile(join(directory, NOTEBOOK_FILE), "utf8"));
    return {
      id,
      title: meta.title,
      created: meta.created,
      updated: meta.updated,
      style: meta.style,
      numbering: meta.numbering,
      statements: meta.statements,
      notation: meta.notation,
    };
  } catch {
    return unread(id);
  }
}

/**
 * Dated notebooks come first, by `created` ascending as text, then by id.
 * A notebook with an empty `created` follows every dated one, ordered by id.
 */
function compareNotebooks(left: NotebookSummary, right: NotebookSummary): number {
  const leftBlank = left.created.length === 0;
  const rightBlank = right.created.length === 0;
  if (leftBlank !== rightBlank) return leftBlank ? 1 : -1;
  if (left.created < right.created) return -1;
  if (left.created > right.created) return 1;
  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

/**
 * Every notebook under `root`.
 * A file that cannot be read is listed with an empty title, empty instants,
 * the mathematics style, and the default numbering, after every notebook
 * that has a `created` value.
 */
export async function listNotebooks(root: string): Promise<NotebookSummary[]> {
  const canonical = await realpath(root);
  const entries = await readdir(canonical, { withFileTypes: true });
  const summaries: NotebookSummary[] = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    if (!ENTITY_ID_PATTERN.test(entry.name)) continue;
    const directory = join(canonical, entry.name);
    if (!(await hasRegularFile(join(directory, NOTEBOOK_FILE)))) continue;
    summaries.push(await readSummary(directory, entry.name));
  }
  summaries.sort(compareNotebooks);
  return summaries;
}

/**
 * Create a notebook at `root` and write `notebook.json`.
 * The title is trimmed by `applyNotebookPatch`, the same rule as a page title.
 * The file is the metadata `newNotebook` returns, so it includes the style and the numbering.
 * Nothing else is written. The id is new among the directories there.
 */
export async function createNotebook(
  root: string,
  now: Date,
  title = "",
): Promise<{ id: string }> {
  const canonical = await realpath(root);
  const id = allocateEntityId(await takenIds(canonical));
  const created = join(canonical, id);
  assertInsideRoot(canonical, created);
  await mkdir(created);
  const resolved = await realpath(created);
  assertInsideRoot(canonical, resolved);
  const meta = applyNotebookPatch(newNotebook(now), { title }, now);
  await writeAtomic(join(resolved, NOTEBOOK_FILE), formatNotebook(meta));
  return { id };
}

/**
 * The canonical directory of one notebook.
 * The thrown error is `Unknown notebook.` when the id fails the grammar, the
 * entry is missing, a symbolic link, or not a directory, the directory
 * resolves outside `root`, or `notebook.json` is not a regular file.
 */
export async function resolveNotebook(root: string, id: string): Promise<string> {
  if (!ENTITY_ID_PATTERN.test(id)) unknownNotebook();
  const canonical = await realpath(root);
  const directory = join(canonical, id);
  let info;
  try {
    info = await lstat(directory);
  } catch (error) {
    if (isEnoent(error)) unknownNotebook();
    throw error;
  }
  if (info.isSymbolicLink() || !info.isDirectory()) unknownNotebook();
  const resolved = await realpath(directory);
  assertInsideRoot(canonical, resolved);
  if (!(await hasRegularFile(join(resolved, NOTEBOOK_FILE)))) unknownNotebook();
  return resolved;
}

async function parsedNotebook(directory: string): Promise<NotebookMeta> {
  try {
    return parseNotebook(await readFile(join(directory, NOTEBOOK_FILE), "utf8"));
  } catch {
    return unknownNotebook();
  }
}

/** Apply a patch to one notebook and mark it updated. A file that cannot be parsed is `Unknown notebook.` */
export async function updateNotebook(
  root: string,
  id: string,
  patch: NotebookPatch,
  now: Date,
): Promise<NotebookSummary> {
  const directory = await resolveNotebook(root, id);
  const next = applyNotebookPatch(await parsedNotebook(directory), patch, now);
  await writeAtomic(join(directory, NOTEBOOK_FILE), formatNotebook(next));
  return {
    id,
    title: next.title,
    created: next.created,
    updated: next.updated,
    style: next.style,
    numbering: next.numbering,
    statements: next.statements,
    notation: next.notation,
  };
}

/** Move one notebook directory to the system trash. An unknown notebook is refused, and nothing is moved. */
export async function deleteNotebook(root: string, id: string, trashItem: TrashItem): Promise<void> {
  const directory = await resolveNotebook(root, id);
  await trashItem(directory);
}
