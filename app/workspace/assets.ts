/**
 * The asset directories of an opened folder.
 * An asset is a real directory directly under `assets`. A symbolic link is
 * skipped and not followed.
 */

import { lstat, readdir, realpath } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { ASSETS_DIR, type AssetSummary } from "../contract.ts";

function unknownAsset(): never {
  throw new Error("Unknown asset.");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

/** A directory name that cannot leave `assets`. A hidden name is not an asset. */
export function assetName(id: string): boolean {
  if (id.length === 0 || id.startsWith(".")) return false;
  if (id.includes("/") || id.includes("\\") || id.includes("\0")) return false;
  return id !== "." && id !== "..";
}

function assertInside(parent: string, target: string): void {
  const fromParent = relative(parent, target);
  if (fromParent.startsWith("..") || isAbsolute(fromParent)) unknownAsset();
}

async function assetsRoot(root: string): Promise<string | null> {
  const canonical = await realpath(root);
  const directory = join(canonical, ASSETS_DIR);
  let info;
  try {
    info = await lstat(directory);
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
  if (info.isSymbolicLink() || !info.isDirectory()) return null;
  const resolved = await realpath(directory);
  assertInside(canonical, resolved);
  return resolved;
}

/**
 * Every asset under `root`, in the order of the directory names.
 * A missing `assets` directory, or one that is not a real directory, is an empty list.
 */
export async function listAssets(root: string): Promise<AssetSummary[]> {
  const directory = await assetsRoot(root);
  if (directory === null) return [];
  const entries = await readdir(directory, { withFileTypes: true });
  const names: string[] = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
    if (!assetName(entry.name)) continue;
    names.push(entry.name);
  }
  names.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  return names.map((id) => ({ id }));
}

/**
 * The canonical directory of one asset.
 * The thrown error is `Unknown asset.` when the name is not an asset name,
 * `assets` is missing, or the entry is missing, a symbolic link, or not a directory.
 */
export async function resolveAsset(root: string, id: string): Promise<string> {
  if (!assetName(id)) unknownAsset();
  const directory = await assetsRoot(root);
  if (directory === null) unknownAsset();
  const target = join(directory, id);
  let info;
  try {
    info = await lstat(target);
  } catch (error) {
    if (isEnoent(error)) unknownAsset();
    throw error;
  }
  if (info.isSymbolicLink() || !info.isDirectory()) unknownAsset();
  const resolved = await realpath(target);
  if (relative(directory, resolved) !== id) unknownAsset();
  return resolved;
}
