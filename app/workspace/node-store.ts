/**
 * Read and write the page tree of an opened folder.
 * A page is a directory whose name is an entity id and which holds `body.md`.
 * Sibling order is `order.json`. Symbolic links are skipped and not followed.
 */

import { lstat, mkdir, readdir, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/mentions.ts";
import {
  BODY_FILE,
  NEW_PAGE_MARKDOWN,
  ORDER_FILE,
  type PageMove,
  type PageNode,
} from "../contract.ts";
import { allocateEntityId } from "./identity.ts";
import { mergeChildren } from "./order.ts";
import { pageTitle } from "./title.ts";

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
  if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) {
    unknownPage();
  }
}

function isInsidePage(pageDir: string, destinationDir: string): boolean {
  const fromPage = relative(pageDir, destinationDir);
  return fromPage === "" || (!fromPage.startsWith("..") && !isAbsolute(fromPage));
}

async function recordedChildren(dir: string): Promise<readonly string[] | null> {
  const orderPath = join(dir, ORDER_FILE);
  let info;
  try {
    info = await lstat(orderPath);
  } catch (error) {
    if (isEnoent(error)) {
      return null;
    }
    throw error;
  }
  if (!info.isFile()) {
    return null;
  }
  const text = await readFile(orderPath, "utf8");
  return parseOrder(text);
}

function parseOrder(text: string): readonly string[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }
  const children = (parsed as { children?: unknown }).children;
  if (!Array.isArray(children)) {
    return null;
  }
  const ids: string[] = [];
  for (const child of children) {
    if (typeof child !== "string") {
      return null;
    }
    ids.push(child);
  }
  return ids;
}

async function hasRegularBody(pageDir: string): Promise<boolean> {
  try {
    const info = await lstat(join(pageDir, BODY_FILE));
    return info.isFile();
  } catch (error) {
    if (isEnoent(error)) {
      return false;
    }
    throw error;
  }
}

async function presentPageIds(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const ids: string[] = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) {
      continue;
    }
    if (!ENTITY_ID_PATTERN.test(entry.name)) {
      continue;
    }
    if (!(await hasRegularBody(join(dir, entry.name)))) {
      continue;
    }
    ids.push(entry.name);
  }
  return ids;
}

async function mergedOrder(dir: string): Promise<string[]> {
  return mergeChildren(await recordedChildren(dir), await presentPageIds(dir));
}

async function writeOrder(dir: string, children: readonly string[]): Promise<void> {
  const orderPath = join(dir, ORDER_FILE);
  try {
    const info = await lstat(orderPath);
    if (info.isSymbolicLink()) {
      await unlink(orderPath);
    }
  } catch (error) {
    if (!isEnoent(error)) {
      throw error;
    }
  }
  const text = JSON.stringify({ children }, null, 2) + "\n";
  await writeFile(orderPath, text, "utf8");
}

async function regularBody(pageDir: string): Promise<string> {
  const bodyPath = join(pageDir, BODY_FILE);
  let info;
  try {
    info = await lstat(bodyPath);
  } catch (error) {
    if (isEnoent(error)) {
      unknownPage();
    }
    throw error;
  }
  if (!info.isFile()) {
    unknownPage();
  }
  return bodyPath;
}

async function findPage(root: string, id: string): Promise<string | null> {
  const walk = async (dir: string): Promise<string | null> => {
    const ids = await presentPageIds(dir);
    for (const childId of ids) {
      const resolved = await realpath(join(dir, childId));
      assertInsideRoot(root, resolved);
      if (childId === id) {
        return resolved;
      }
      const nested = await walk(resolved);
      if (nested !== null) {
        return nested;
      }
    }
    return null;
  };
  return walk(root);
}

async function resolvePage(root: string, id: string): Promise<string> {
  if (!ENTITY_ID_PATTERN.test(id)) {
    unknownPage();
  }
  const found = await findPage(root, id);
  if (found === null) {
    unknownPage();
  }
  return found;
}

async function collectIds(root: string): Promise<Set<string>> {
  const taken = new Set<string>();
  const walk = async (dir: string): Promise<void> => {
    const ids = await presentPageIds(dir);
    for (const id of ids) {
      taken.add(id);
      const resolved = await realpath(join(dir, id));
      assertInsideRoot(root, resolved);
      await walk(resolved);
    }
  };
  await walk(root);
  return taken;
}

async function readPages(root: string, dir: string): Promise<PageNode[]> {
  const ordered = await mergedOrder(dir);
  const nodes: PageNode[] = [];
  for (const id of ordered) {
    const resolved = await realpath(join(dir, id));
    assertInsideRoot(root, resolved);
    const markdown = await readFile(await regularBody(resolved), "utf8");
    nodes.push({
      id,
      title: pageTitle(markdown),
      children: await readPages(root, resolved),
    });
  }
  return nodes;
}

function withIdAtEnd(ids: readonly string[], id: string): string[] {
  const next = ids.filter((child) => child !== id);
  next.push(id);
  return next;
}

/** The page tree under `root`, in sibling order. */
export async function listTree(root: string): Promise<readonly PageNode[]> {
  const canonical = await realpath(root);
  return readPages(canonical, canonical);
}

/** The markdown of one page. The page must already exist. */
export async function readBody(root: string, id: string): Promise<string> {
  const canonical = await realpath(root);
  const pageDir = await resolvePage(canonical, id);
  return readFile(await regularBody(pageDir), "utf8");
}

/** Replace the markdown of one page. A missing page is not created. */
export async function writeBody(root: string, id: string, markdown: string): Promise<void> {
  const canonical = await realpath(root);
  const pageDir = await resolvePage(canonical, id);
  await writeFile(await regularBody(pageDir), markdown, "utf8");
}

/** Create a page under `parentId`, or at `root` when `parentId` is null. */
export async function createPage(
  root: string,
  parentId: string | null,
): Promise<{ id: string; title: string }> {
  const canonical = await realpath(root);
  const parentDir = parentId === null ? canonical : await resolvePage(canonical, parentId);
  const id = allocateEntityId(await collectIds(canonical));
  const created = join(parentDir, id);
  assertInsideRoot(canonical, created);
  await mkdir(created);
  const resolved = await realpath(created);
  assertInsideRoot(canonical, resolved);
  await writeFile(join(resolved, BODY_FILE), NEW_PAGE_MARKDOWN, "utf8");
  const merged = withIdAtEnd(await mergedOrder(parentDir), id);
  await writeOrder(parentDir, merged);
  return { id, title: pageTitle(NEW_PAGE_MARKDOWN) };
}

/** Place one page among the destination parent's children. */
export async function movePage(root: string, move: PageMove): Promise<void> {
  if (!Number.isInteger(move.index) || move.index < 0) {
    unknownPage();
  }
  if (!ENTITY_ID_PATTERN.test(move.id)) {
    unknownPage();
  }
  if (move.parentId !== null && !ENTITY_ID_PATTERN.test(move.parentId)) {
    unknownPage();
  }
  const canonical = await realpath(root);
  const pageDir = await resolvePage(canonical, move.id);
  if (move.parentId === move.id) {
    pageInsideItself();
  }
  const destinationDir =
    move.parentId === null ? canonical : await resolvePage(canonical, move.parentId);
  if (isInsidePage(pageDir, destinationDir)) {
    pageInsideItself();
  }
  const oldParentDir = await realpath(dirname(pageDir));
  assertInsideRoot(canonical, oldParentDir);
  const oldOrder = await mergedOrder(oldParentDir);
  const destinationOrder =
    oldParentDir === destinationDir ? oldOrder : await mergedOrder(destinationDir);
  const oldNext = oldOrder.filter((child) => child !== move.id);
  const destinationBase =
    oldParentDir === destinationDir
      ? oldNext
      : destinationOrder.filter((child) => child !== move.id);
  const index = Math.min(move.index, destinationBase.length);
  const destinationNext = [...destinationBase];
  destinationNext.splice(index, 0, move.id);
  if (oldParentDir !== destinationDir) {
    const target = join(destinationDir, move.id);
    assertInsideRoot(canonical, target);
    await rename(pageDir, target);
    await writeOrder(oldParentDir, oldNext);
    await writeOrder(destinationDir, destinationNext);
    return;
  }
  await writeOrder(oldParentDir, destinationNext);
}
