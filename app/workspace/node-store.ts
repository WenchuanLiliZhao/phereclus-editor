/**
 * Read and write the nodes of an opened folder.
 * A node is a directory at the root whose name is an entity id and which holds
 * `meta.json` and `body.json`. The sidebar is `sidebar.json` at that root.
 * An old `trash.json` is only read so those directories stay out of the tree
 * until they are moved to the system trash. Symbolic links are skipped and not followed.
 */

import { randomBytes } from "node:crypto";
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import {
  BODY_FILE,
  META_FILE,
  SIDEBAR_FILE,
  UNTITLED_TITLE,
  type BodyFile,
  type MetaPatch,
  type NodeMeta,
  type PageMove,
  type PageNode,
  type SidebarItem,
  type WorkspaceListing,
} from "../contract.ts";
import { formatBody, newBody, readBodyValue } from "./body.ts";
import { allocateEntityId } from "./identity.ts";
import { applyPatch, formatMeta, newMeta, parseMeta, touch } from "./meta.ts";
import { contains, formatSidebar, insertNode, parseSidebar, reconcile, removeNode } from "./sidebar.ts";

/** The file an earlier build used to keep pages out of the sidebar. */
const LEGACY_TRASH_FILE = "trash.json";

/** Move one absolute path into the system trash. The caller has already checked the path. */
export type TrashItem = (path: string) => Promise<void>;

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Ids recorded in an old trash file.
 * A missing, linked, or invalid file yields an empty list, and the file is not written.
 * Those directories stay out of the tree until `releaseStoredTrash` moves them.
 */
async function heldIds(root: string): Promise<string[]> {
  const path = join(root, LEGACY_TRASH_FILE);
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    if (isEnoent(error)) return [];
    throw error;
  }
  if (info.isSymbolicLink() || !info.isFile()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch {
    return [];
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.entries)) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const entry of parsed.entries) {
    if (!isRecord(entry) || typeof entry.id !== "string" || seen.has(entry.id)) continue;
    seen.add(entry.id);
    ids.push(entry.id);
  }
  return ids;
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
  return reconcile(await readSidebarItems(root), present, await heldIds(root));
}

/**
 * The page tree under `root`, in the order the sidebar records.
 * The sidebar file is not written.
 */
export async function listTree(root: string): Promise<WorkspaceListing> {
  const canonical = await realpath(root);
  const present = await presentNodeIds(canonical);
  const items = reconcile(await readSidebarItems(canonical), present, await heldIds(canonical));
  return { tree: await pagesFrom(canonical, items) };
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
  const placed = insertNode(
    reconcile(
      await readSidebarItems(canonical),
      present.filter((candidate) => candidate !== id),
      await heldIds(canonical),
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

function nodeIds(node: SidebarItem): string[] {
  return [node.id, ...node.children.flatMap(nodeIds)];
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
 * Move one page, and the pages nested under it, to the system trash.
 * The directories are moved before the sidebar is written. A crash after a
 * move and before that write leaves the next listing to drop a missing id.
 * An id that is not in the tree is refused, and nothing is moved.
 * The metadata and the document are not rewritten.
 */
export async function deletePage(root: string, id: string, trashItem: TrashItem): Promise<void> {
  if (!ENTITY_ID_PATTERN.test(id)) unknownPage();
  const canonical = await realpath(root);
  await resolveNode(canonical, id);
  const lifted = removeNode(await currentItems(canonical), id);
  if (lifted.removed === null) unknownPage();
  for (const pageId of nodeIds(lifted.removed)) {
    const resolved = await realpath(join(canonical, pageId));
    assertInsideRoot(canonical, resolved);
    if (resolved === canonical) unknownPage();
    await trashItem(resolved);
  }
  await writeSidebar(canonical, lifted.items);
}

/**
 * Move directories named by an old trash file into the system trash, then remove the file.
 * A missing file does nothing. A symbolic link of that name is removed and not followed.
 * A directory that is already gone is skipped. The sidebar file is not written.
 */
export async function releaseStoredTrash(root: string, trashItem: TrashItem): Promise<void> {
  const canonical = await realpath(root);
  const path = join(canonical, LEGACY_TRASH_FILE);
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
  if (!info.isFile()) return;
  const recorded = itemIds(await readSidebarItems(canonical));
  for (const id of await heldIds(canonical)) {
    if (recorded.has(id)) continue;
    if (!ENTITY_ID_PATTERN.test(id)) continue;
    const dir = join(canonical, id);
    let dirInfo;
    try {
      dirInfo = await lstat(dir);
    } catch (error) {
      if (isEnoent(error)) continue;
      throw error;
    }
    if (dirInfo.isSymbolicLink() || !dirInfo.isDirectory()) continue;
    const resolved = await realpath(dir);
    assertInsideRoot(canonical, resolved);
    if (resolved === canonical) continue;
    await trashItem(resolved);
  }
  await unlink(path);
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
