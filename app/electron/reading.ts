/**
 * The page last read in a workspace, and the rows closed in each notebook.
 * The file is `reading.json` in the application's own data directory, not in a workspace.
 * A key is the absolute path of a workspace. The window never receives that path.
 * A launch that is held does not read or write the file.
 * A damaged file is no record. It does not affect `shell.json`.
 * A path that is no longer a directory is left out when the file is written.
 */

import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import type { ReadingPlace } from "../contract.ts";

const READING_FILE = "reading.json";

export type { ReadingPlace };

const emptyPlace: ReadingPlace = { notebookId: null, pageId: null, collapsed: {} };

type StoredPlace = {
  notebookId?: string;
  pageId?: string;
  collapsed: Record<string, string[]>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function acceptedId(value: unknown): value is string {
  return typeof value === "string" && ENTITY_ID_PATTERN.test(value);
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isDirectory();
  } catch {
    return false;
  }
}

function idsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (acceptedId(item) && !ids.includes(item)) ids.push(item);
  }
  return ids;
}

function placeOf(value: unknown): ReadingPlace {
  if (!isRecord(value)) return emptyPlace;
  const notebookId = acceptedId(value.notebookId) ? value.notebookId : null;
  const pageId = notebookId !== null && acceptedId(value.pageId) ? value.pageId : null;
  const collapsed: Record<string, string[]> = {};
  if (isRecord(value.collapsed)) {
    for (const [key, list] of Object.entries(value.collapsed)) {
      if (!acceptedId(key)) continue;
      collapsed[key] = idsOf(list);
    }
  }
  return { notebookId, pageId, collapsed };
}

async function readFilePlaces(dataDir: string): Promise<Map<string, ReadingPlace>> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(dataDir, READING_FILE), "utf8"));
    if (!isRecord(parsed)) return new Map();
    const places = new Map<string, ReadingPlace>();
    for (const [root, value] of Object.entries(parsed)) {
      if (root.length === 0) continue;
      places.set(root, placeOf(value));
    }
    return places;
  } catch {
    return new Map();
  }
}

function storedPlace(place: ReadingPlace): StoredPlace {
  const collapsed: Record<string, string[]> = {};
  for (const [notebookId, ids] of Object.entries(place.collapsed)) {
    if (!acceptedId(notebookId)) continue;
    collapsed[notebookId] = idsOf(ids);
  }
  const stored: StoredPlace = { collapsed };
  if (place.notebookId !== null) stored.notebookId = place.notebookId;
  if (place.pageId !== null) stored.pageId = place.pageId;
  return stored;
}

async function writeFilePlaces(dataDir: string, places: ReadonlyMap<string, ReadingPlace>): Promise<void> {
  const record: Record<string, StoredPlace> = {};
  for (const [root, place] of places) {
    if (!(await isDirectory(root))) continue;
    record[root] = storedPlace(place);
  }
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, READING_FILE), `${JSON.stringify(record, null, 2)}\n`, "utf8");
}

/**
 * The record for `root`.
 * A held launch, and a missing or damaged file, yield none of the stored page.
 * A missing or damaged file still yields an empty place, so the contents start open.
 * A held launch yields null and does not read the file.
 */
export async function readReading(dataDir: string, root: string, held: boolean): Promise<ReadingPlace | null> {
  if (held) return null;
  const places = await readFilePlaces(dataDir);
  return places.get(root) ?? emptyPlace;
}

/**
 * Records the page last read in `root`, and leaves the closed rows as they are.
 * A held launch, an id outside the grammar, or a root that is not a directory writes nothing.
 * A path that is no longer a directory is dropped from the file.
 */
export async function rememberPage(
  dataDir: string,
  root: string,
  notebookId: string,
  pageId: string,
  held: boolean,
): Promise<void> {
  if (held || !acceptedId(notebookId) || !acceptedId(pageId)) return;
  const places = await readFilePlaces(dataDir);
  if (await isDirectory(root)) {
    const current = places.get(root) ?? emptyPlace;
    places.set(root, { notebookId, pageId, collapsed: current.collapsed });
  } else {
    places.delete(root);
  }
  await writeFilePlaces(dataDir, places);
}

/**
 * Replaces the closed rows of one notebook, and leaves the page last read as it is.
 * A held launch, or a notebook id outside the grammar, writes nothing.
 * An id outside the grammar is left out of the list. A path that is no longer a directory is dropped.
 */
export async function rememberCollapsed(
  dataDir: string,
  root: string,
  notebookId: string,
  collapsed: readonly string[],
  held: boolean,
): Promise<void> {
  if (held || !acceptedId(notebookId)) return;
  const places = await readFilePlaces(dataDir);
  if (await isDirectory(root)) {
    const current = places.get(root) ?? emptyPlace;
    places.set(root, {
      notebookId: current.notebookId,
      pageId: current.pageId,
      collapsed: { ...current.collapsed, [notebookId]: idsOf(collapsed) },
    });
  } else {
    places.delete(root);
  }
  await writeFilePlaces(dataDir, places);
}
