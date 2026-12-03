/**
 * The page last read in a workspace, the tabs open there, and the rows closed in each notebook.
 * The file is `reading.json` in the application's own data directory, not in a workspace.
 * A key is the absolute path of a workspace. The window never receives that path.
 * A launch that is held does not read or write the file.
 * A damaged file is no record. It does not affect `shell.json`.
 * A path that is no longer a directory is left out when the file is written.
 * Writes are taken one at a time, so a page and a row of tabs cannot erase each other.
 */

import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import type { ReadingPlace, ReadingTab } from "../contract.ts";

const READING_FILE = "reading.json";

export type { ReadingPlace };

const emptyPlace: ReadingPlace = { notebookId: null, pageId: null, collapsed: {}, tabs: null, active: 0 };

type StoredPlace = {
  notebookId?: string;
  pageId?: string;
  collapsed: Record<string, string[]>;
  tabs?: ReadingTab[];
  active?: number;
};

let pending: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = pending.then(work, work);
  pending = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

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

function tabOf(value: unknown): ReadingTab | null {
  if (!isRecord(value)) return null;
  if (value.kind === "home" || value.kind === "settings") return { kind: value.kind };
  if (value.kind === "notebook" && acceptedId(value.notebookId)) {
    return { kind: "notebook", notebookId: value.notebookId };
  }
  if (value.kind === "notebookSettings" && acceptedId(value.notebookId)) {
    return { kind: "notebookSettings", notebookId: value.notebookId };
  }
  if (value.kind === "page" && acceptedId(value.notebookId) && acceptedId(value.pageId)) {
    return { kind: "page", notebookId: value.notebookId, pageId: value.pageId };
  }
  return null;
}

function keptRow(items: readonly unknown[], active: number): { tabs: ReadingTab[]; active: number } {
  const stated = Number.isInteger(active) && active >= 0 ? active : 0;
  const tabs: ReadingTab[] = [];
  let chosen = -1;
  let before = -1;
  let after = -1;
  for (let index = 0; index < items.length; index += 1) {
    const tab = tabOf(items[index]);
    if (tab === null) continue;
    const kept = tabs.length;
    tabs.push(tab);
    if (index === stated) chosen = kept;
    else if (index < stated) before = kept;
    else if (after < 0) after = kept;
  }
  if (tabs.length === 0) return { tabs, active: 0 };
  const next = chosen >= 0 ? chosen : before >= 0 ? before : after;
  return { tabs, active: next < 0 ? 0 : next };
}

function tabsOf(value: unknown): { tabs: readonly ReadingTab[] | null; active: number } {
  if (!isRecord(value) || !Object.prototype.hasOwnProperty.call(value, "tabs") || !Array.isArray(value.tabs)) {
    return { tabs: null, active: 0 };
  }
  const stated = typeof value.active === "number" ? value.active : 0;
  const row = keptRow(value.tabs, stated);
  if (value.tabs.length > 0 && row.tabs.length === 0) return { tabs: null, active: 0 };
  return row;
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
  const row = tabsOf(value);
  return { notebookId, pageId, collapsed, tabs: row.tabs, active: row.active };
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
  if (place.tabs !== null) {
    stored.tabs = place.tabs.map((tab) => ({ ...tab }));
    stored.active = place.active;
  }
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
  await enqueue(async () => {
    const places = await readFilePlaces(dataDir);
    if (await isDirectory(root)) {
      const current = places.get(root) ?? emptyPlace;
      places.set(root, {
        notebookId,
        pageId,
        collapsed: current.collapsed,
        tabs: current.tabs,
        active: current.active,
      });
    } else {
      places.delete(root);
    }
    await writeFilePlaces(dataDir, places);
  });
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
  await enqueue(async () => {
    const places = await readFilePlaces(dataDir);
    if (await isDirectory(root)) {
      const current = places.get(root) ?? emptyPlace;
      places.set(root, {
        notebookId: current.notebookId,
        pageId: current.pageId,
        collapsed: { ...current.collapsed, [notebookId]: idsOf(collapsed) },
        tabs: current.tabs,
        active: current.active,
      });
    } else {
      places.delete(root);
    }
    await writeFilePlaces(dataDir, places);
  });
}

/**
 * Replaces the open tabs of `root`, and leaves the closed rows as they are.
 * When the tab in front is a page, that page becomes the page last read. Any other tab leaves the page as it was.
 * A held launch writes nothing. A tab outside the grammar is left out.
 * A path that is no longer a directory is dropped from the file.
 */
export async function rememberTabs(
  dataDir: string,
  root: string,
  tabs: readonly unknown[],
  active: number,
  held: boolean,
): Promise<void> {
  if (held) return;
  await enqueue(async () => {
    const places = await readFilePlaces(dataDir);
    if (!(await isDirectory(root))) {
      places.delete(root);
      await writeFilePlaces(dataDir, places);
      return;
    }
    const current = places.get(root) ?? emptyPlace;
    const row = keptRow(tabs, active);
    const shown = row.tabs[row.active];
    places.set(root, {
      notebookId: shown?.kind === "page" ? shown.notebookId : current.notebookId,
      pageId: shown?.kind === "page" ? shown.pageId : current.pageId,
      collapsed: current.collapsed,
      tabs: row.tabs,
      active: row.active,
    });
    await writeFilePlaces(dataDir, places);
  });
}
