/**
 * One image stored with a page.
 * The file is the single image in `<page>/figures/<src>/`. The reply is a data URL.
 * A link is not followed.
 */

import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { extname, isAbsolute, join, relative } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";

const TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

const LIMIT = 8 * 1024 * 1024;

function missing(): never {
  throw new Error("Missing figure.");
}

function assertInside(root: string, target: string): void {
  const fromRoot = relative(root, target);
  if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) missing();
}

/** The figure directory named by `src` on the page. A link is not followed. */
export async function figureDirectory(root: string, pageId: string, src: string): Promise<string> {
  if (!ENTITY_ID_PATTERN.test(pageId) || !ENTITY_ID_PATTERN.test(src)) missing();
  const notebook = await realpath(root);
  const page = await realpath(join(notebook, pageId));
  assertInside(notebook, page);
  const dir = join(page, "figures", src);
  const info = await lstat(dir);
  if (info.isSymbolicLink() || !info.isDirectory()) missing();
  const resolved = await realpath(dir);
  assertInside(page, resolved);
  return resolved;
}

/** The data URL of the image named by `src` on the page. Anything else is `Missing figure.` */
export async function readFigureFile(root: string, pageId: string, src: string): Promise<string> {
  const resolved = await figureDirectory(root, pageId, src);
  const entries = await readdir(resolved, { withFileTypes: true });
  const files = entries.filter((entry) => {
    if (entry.isSymbolicLink() || !entry.isFile()) return false;
    return TYPES[extname(entry.name).toLowerCase()] !== undefined;
  });
  if (files.length !== 1) missing();
  const name = files[0].name;
  const file = join(resolved, name);
  const fileInfo = await lstat(file);
  if (fileInfo.isSymbolicLink() || !fileInfo.isFile() || fileInfo.size > LIMIT) missing();
  const bytes = await readFile(file);
  const mime = TYPES[extname(name).toLowerCase()];
  return `data:${mime};base64,${bytes.toString("base64")}`;
}
