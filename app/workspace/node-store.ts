/**
 * Read and write the nodes of an opened folder.
 * A node is a directory at the root whose name is an entity id and which holds
 * `meta.json` and `body.json`. The sidebar is `sidebar.json` at that root.
 * The trash is `trash.json` beside it. Symbolic links are skipped and not followed.
 */

import { randomBytes } from "node:crypto";
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import {
  BODY_FILE,
  META_FILE,
  SIDEBAR_FILE,
  TRASH_FILE,
  UNTITLED_TITLE,
  type BodyFile,
  type MetaPatch,
  type NodeMeta,
  type PageMove,
  type PageNode,
  type SidebarItem,
  type TrashEntry,
  type TrashedPage,
  type WorkspaceListing,
} from "../contract.ts";
import { formatBody, newBody, readBodyValue } from "./body.ts";
import { allocateEntityId } from "./identity.ts";
import { applyPatch, formatMeta, newMeta, parseMeta, touch } from "./meta.ts";
import {
  contains,
  formatSidebar,
  formatTrash,
  insertNode,
  parseSidebar,
  parseTrash,
  reconcile,
  removeNode,
} from "./sidebar.ts";

function unknownPage(): never {
  throw new Error("Unknown page.");
}

function pageInsideItself(): never {
  throw new Error("A page cannot be placed inside itself.");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

function assertInsideRoot(root: string, target: string): void {
  const fromRoot = relative(root, target);
  if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) unknownPage();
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

async function presentNodeIds(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const ids: string[] = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    if (!ENTITY_ID_PATTERN.test(entry.name)) continue;
    const dir = join(root, entry.name);
    if (
      (await hasRegularFile(join(dir, META_FILE))) &&
      (await hasRegularFile(join(dir, BODY_FILE)))
    ) {
      ids.push(entry.name);
    }
  }
  return ids;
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

async function readSidebarItems(root: string): Promise<readonly SidebarItem[]> {
  const path = join(root, SIDEBAR_FILE);
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (isEnoent(error)) return [];
    throw error;
  }
  if (info.isSymbolicLink() || !info.isFile()) return [];
  const parsed = parseSidebar(await readFile(path, "utf8"));
  return parsed === null ? [] : parsed.items;
}

/** Keep an invalid sidebar file, under another name, before a sidebar is written. */
async function retireInvalidSidebar(root: string): Promise<void> {
  const path = join(root, SIDEBAR_FILE);
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (isEnoent(error)) return;
    throw error;
  }
  if (info.isSymbolicLink()) {
    await unlink(path);
    return;
  }
  if (!info.isFile()) {
    await rename(path, join(root, "sidebar.invalid.json"));
    return;
  }
  const parsed = parseSidebar(await readFile(path, "utf8"));
  if (parsed === null) await rename(path, join(root, "sidebar.invalid.json"));
}

async function writeSidebar(root: string, items: readonly SidebarItem[]): Promise<void> {
  await retireInvalidSidebar(root);
  await writeAtomic(join(root, SIDEBAR_FILE), formatSidebar(items));
}

/** Entries in `trash.json`. A missing, linked, or invalid file is an empty list. */
async function readTrashEntries(root: string): Promise<readonly TrashEntry[]> {
  const path = join(root, TRASH_FILE);
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (isEnoent(error)) return [];
    throw error;
  }
  if (info.isSymbolicLink() || !info.isFile()) return [];
  const parsed = parseTrash(await readFile(path, "utf8"));
  return parsed === null ? [] : parsed.entries;
}

/** Keep an invalid trash file, under another name, before a trash file is written. */
async function retireInvalidTrash(root: string): Promise<void> {
  const path = join(root, TRASH_FILE);
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (isEnoent(error)) return;
    throw error;
  }
  if (info.isSymbolicLink()) {
    await unlink(path);
    return;
  }
  if (!info.isFile()) {
    await rename(path, join(root, "trash.invalid.json"));
    return;
  }
  const parsed = parseTrash(await readFile(path, "utf8"));
  if (parsed === null) await rename(path, join(root, "trash.invalid.json"));
}

async function writeTrash(root: string, entries: readonly TrashEntry[]): Promise<void> {
  await retireInvalidTrash(root);
  await writeAtomic(join(root, TRASH_FILE), formatTrash(entries));
}

function itemIds(items: readonly SidebarItem[]): Set<string> {
  const ids = new Set<string>();
  const walk = (list: readonly SidebarItem[]): void => {
    for (const item of list) {
      ids.add(item.id);
      walk(item.children);
    }
  };
  walk(items);
  return ids;
}

/**
 * Drop a trash entry whose id names no node, then one whose id the sidebar
 * file already holds, then a repeated id after the first that remains.
 * The caller writes the file when a listing is what dropped the entry.
 */
function cleanTrash(
  entries: readonly TrashEntry[],
  present: readonly string[],
  sidebar: readonly SidebarItem[],
): { entries: TrashEntry[]; dropped: boolean } {
  const presentIds = new Set(present);
  const recorded = itemIds(sidebar);
  const seen = new Set<string>();
  const kept: TrashEntry[] = [];
  for (const entry of entries) {
    if (!presentIds.has(entry.id) || recorded.has(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    kept.push(entry);
  }
  return { entries: kept, dropped: kept.length !== entries.length };
}

async function readRecords(
  root: string,
  present: readonly string[],
): Promise<{
  sidebar: readonly SidebarItem[];
  trash: { entries: TrashEntry[]; dropped: boolean };
}> {
  const sidebar = await readSidebarItems(root);
  const trash = cleanTrash(await readTrashEntries(root), present, sidebar);
  return { sidebar, trash };
}

async function titleOf(dir: string): Promise<string> {
  try {
    return parseMeta(await readFile(join(dir, META_FILE), "utf8")).title;
  } catch {
    return UNTITLED_TITLE;
  }
}

async function pagesFrom(root: string, items: readonly SidebarItem[]): Promise<PageNode[]> {
  const pages: PageNode[] = [];
  for (const item of items) {
    pages.push({
      id: item.id,
      title: await titleOf(join(root, item.id)),
      children: await pagesFrom(root, item.children),
    });
  }
  return pages;
}

async function resolveNode(root: string, id: string): Promise<string> {
  if (!ENTITY_ID_PATTERN.test(id)) unknownPage();
  const dir = join(root, id);
  let info;
  try {
    info = await lstat(dir);
  } catch (error) {
    if (isEnoent(error)) unknownPage();
    throw error;
  }
  if (info.isSymbolicLink() || !info.isDirectory()) unknownPage();
  const resolved = await realpath(dir);
  assertInsideRoot(root, resolved);
  if (
    !(await hasRegularFile(join(resolved, META_FILE))) ||
    !(await hasRegularFile(join(resolved, BODY_FILE)))
  ) {
    unknownPage();
  }
  return resolved;
}

async function currentItems(root: string): Promise<SidebarItem[]> {
  const present = await presentNodeIds(root);
  const { sidebar, trash } = await readRecords(root, present);
  return reconcile(
    sidebar,
    present,
    trash.entries.map((entry) => entry.id),
  );
}

async function trashedPages(root: string, entries: readonly TrashEntry[]): Promise<TrashedPage[]> {
  const pages: TrashedPage[] = [];
  for (const entry of entries) {
    pages.push({
      id: entry.id,
      title: await titleOf(join(root, entry.id)),
      parentId: entry.parentId,
      index: entry.index,
    });
  }
  return pages;
}

/**
 * The page tree and the trash under `root`, in their recorded order.
 * The sidebar file is not written. The trash file is written when an entry
 * has to leave.
 */
export async function listTree(root: string): Promise<WorkspaceListing> {
  const canonical = await realpath(root);
  const present = await presentNodeIds(canonical);
  const { sidebar, trash } = await readRecords(canonical, present);
  if (trash.dropped) await writeTrash(canonical, trash.entries);
  const aside = trash.entries.map((entry) => entry.id);
  return {
    tree: await pagesFrom(canonical, reconcile(sidebar, present, aside)),
    trash: await trashedPages(canonical, trash.entries),
  };
}

/** The document of one node. The node must already exist. */
export async function readBody(root: string, id: string): Promise<BodyFile> {
  const canonical = await realpath(root);
  const dir = await resolveNode(canonical, id);
  return parseStoredBody(await readFile(join(dir, BODY_FILE), "utf8"));
}

function parseStoredBody(text: string): BodyFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Invalid body.");
  }
  return readBodyValue(parsed);
}

/** Replace the document of one node and mark it updated. A missing node is not created. */
export async function writeBody(
  root: string,
  id: string,
  body: BodyFile,
  now: Date = new Date(),
): Promise<NodeMeta> {
  const stored = readBodyValue(body);
  const canonical = await realpath(root);
  const dir = await resolveNode(canonical, id);
  const meta = parseMeta(await readFile(join(dir, META_FILE), "utf8"));
  const next = touch(meta, now);
  await writeAtomic(join(dir, BODY_FILE), formatBody(stored));
  await writeAtomic(join(dir, META_FILE), formatMeta(next));
  return next;
}

/** The metadata of one node. */
export async function readMeta(root: string, id: string): Promise<NodeMeta> {
  const canonical = await realpath(root);
  const dir = await resolveNode(canonical, id);
  return parseMeta(await readFile(join(dir, META_FILE), "utf8"));
}

/** Change the title or the aliases of one node, and mark it updated. */
export async function updateMeta(
  root: string,
  id: string,
  patch: MetaPatch,
  now: Date = new Date(),
): Promise<NodeMeta> {
  const canonical = await realpath(root);
  const dir = await resolveNode(canonical, id);
  const next = applyPatch(parseMeta(await readFile(join(dir, META_FILE), "utf8")), patch, now);
  await writeAtomic(join(dir, META_FILE), formatMeta(next));
  return next;
}

/** Create a node under `parentId`, or at the root when `parentId` is null. */
export async function createPage(
  root: string,
  parentId: string | null,
  now: Date = new Date(),
): Promise<{ id: string; title: string }> {
  const canonical = await realpath(root);
  if (parentId !== null) await resolveNode(canonical, parentId);
  const id = allocateEntityId(await takenIds(canonical));
  const created = join(canonical, id);
  assertInsideRoot(canonical, created);
  await mkdir(created);
  const resolved = await realpath(created);
  assertInsideRoot(canonical, resolved);
  const meta = newMeta(now);
  await writeAtomic(join(resolved, BODY_FILE), formatBody(newBody()));
  await writeAtomic(join(resolved, META_FILE), formatMeta(meta));
  const present = await presentNodeIds(canonical);
  const { sidebar, trash } = await readRecords(canonical, present);
  const placed = insertNode(
    reconcile(
      sidebar,
      present.filter((candidate) => candidate !== id),
      trash.entries.map((entry) => entry.id),
    ),
    parentId,
    Number.MAX_SAFE_INTEGER,
    { id, children: [] },
  );
  if (placed === null) {
    await removeNodeDir(canonical, id);
    unknownPage();
  }
  await writeSidebar(canonical, placed);
  return { id, title: meta.title };
}

/** Delete the directory of one node when it is a real directory inside the folder. */
async function removeNodeDir(root: string, id: string): Promise<void> {
  if (!ENTITY_ID_PATTERN.test(id)) unknownPage();
  const dir = join(root, id);
  assertInsideRoot(root, dir);
  let info;
  try {
    info = await lstat(dir);
  } catch (error) {
    if (isEnoent(error)) return;
    throw error;
  }
  if (info.isSymbolicLink() || !info.isDirectory()) return;
  const resolved = await realpath(dir);
  assertInsideRoot(root, resolved);
  if (resolved === root) unknownPage();
  await rm(resolved, { recursive: true });
}

function listed(items: readonly SidebarItem[], id: string): boolean {
  for (const item of items) {
    if (item.id === id || listed(item.children, id)) return true;
  }
  return false;
}

function locate(
  items: readonly SidebarItem[],
  id: string,
  parentId: string | null = null,
): { parentId: string | null; index: number } | null {
  for (const [index, item] of items.entries()) {
    if (item.id === id) return { parentId, index };
    const nested = locate(item.children, id, item.id);
    if (nested !== null) return nested;
  }
  return null;
}

/** The named page first, then the pages nested under it, in sidebar order. */
function entriesFrom(node: SidebarItem, parentId: string | null, index: number): TrashEntry[] {
  const entries: TrashEntry[] = [{ id: node.id, parentId, index }];
  for (const [childIndex, child] of node.children.entries()) {
    entries.push(...entriesFrom(child, node.id, childIndex));
  }
  return entries;
}

/**
 * Move one page and the pages nested under it into the trash.
 * The directories stay. `meta.json` and `body.json` are not written.
 */
export async function moveToTrash(root: string, id: string): Promise<void> {
  if (!ENTITY_ID_PATTERN.test(id)) unknownPage();
  const canonical = await realpath(root);
  await resolveNode(canonical, id);
  const present = await presentNodeIds(canonical);
  const { sidebar, trash } = await readRecords(canonical, present);
  const items = reconcile(
    sidebar,
    present,
    trash.entries.map((entry) => entry.id),
  );
  const place = locate(items, id);
  if (place === null) unknownPage();
  const lifted = removeNode(items, id);
  if (lifted.removed === null) unknownPage();
  const block = entriesFrom(lifted.removed, place.parentId, place.index);
  const moved = new Set(block.map((entry) => entry.id));
  const rest = trash.entries.filter((entry) => !moved.has(entry.id));
  // The trash file is written first. A crash before the sidebar write leaves the
  // pages in both files, and the next listing keeps the sidebar copy.
  await writeTrash(canonical, [...block, ...rest]);
  await writeSidebar(canonical, lifted.items);
}

/**
 * Return one trashed page to the tree, with no children.
 * A page already in the tree is left where it stands.
 * A parent that is in the trash, or missing from the tree, places the page at the end of the root.
 * The trash file is not written.
 */
export async function putBack(root: string, id: string): Promise<void> {
  if (!ENTITY_ID_PATTERN.test(id)) unknownPage();
  const canonical = await realpath(root);
  const present = await presentNodeIds(canonical);
  const { sidebar, trash } = await readRecords(canonical, present);
  const items = reconcile(
    sidebar,
    present,
    trash.entries.map((entry) => entry.id),
  );
  if (listed(items, id)) return;
  const entry = trash.entries.find((candidate) => candidate.id === id);
  if (entry === undefined) unknownPage();
  const parentInTrash =
    entry.parentId !== null && trash.entries.some((candidate) => candidate.id === entry.parentId);
  const parentInTree = entry.parentId !== null && listed(items, entry.parentId);
  const node: SidebarItem = { id, children: [] };
  const atRoot = parentInTrash || (entry.parentId !== null && !parentInTree);
  const placed =
    (atRoot ? null : insertNode(items, entry.parentId, entry.index, node)) ??
    insertNode(items, null, Number.MAX_SAFE_INTEGER, node);
  if (placed === null) unknownPage();
  await writeSidebar(canonical, placed);
}

/**
 * Remove the directories of pages that are in the trash.
 * An id outside the trash is refused, and nothing is removed.
 * The sidebar file and the trash file are not written.
 */
export async function deleteTrashed(root: string, ids: readonly string[]): Promise<void> {
  const canonical = await realpath(root);
  const present = await presentNodeIds(canonical);
  const { trash } = await readRecords(canonical, present);
  const trashed = new Set(trash.entries.map((entry) => entry.id));
  for (const id of ids) {
    if (!trashed.has(id)) unknownPage();
  }
  for (const id of ids) await removeNodeDir(canonical, id);
}

/** Place one node among the destination parent's children. Directories stay where they are. */
export async function movePage(root: string, move: PageMove): Promise<void> {
  if (!Number.isInteger(move.index) || move.index < 0) unknownPage();
  if (!ENTITY_ID_PATTERN.test(move.id)) unknownPage();
  if (move.parentId !== null && !ENTITY_ID_PATTERN.test(move.parentId)) unknownPage();
  const canonical = await realpath(root);
  await resolveNode(canonical, move.id);
  if (move.parentId !== null) await resolveNode(canonical, move.parentId);
  const items = await currentItems(canonical);
  if (move.parentId !== null && contains(items, move.id, move.parentId)) pageInsideItself();
  const lifted = removeNode(items, move.id);
  if (lifted.removed === null) unknownPage();
  const placed = insertNode(lifted.items, move.parentId, move.index, lifted.removed);
  if (placed === null) unknownPage();
  await writeSidebar(canonical, placed);
}
