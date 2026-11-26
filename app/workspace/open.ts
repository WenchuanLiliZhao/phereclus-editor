/**
 * Opening a folder as a workspace.
 * A folder is usable as it stands. What it lacks is added, and nothing it
 * already holds is changed. A folder that is itself a notebook is not a workspace.
 */

import { lstat, mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { NOTEBOOK_FILE } from "../contract.ts";
import { WORKSPACE_DIR, WORKSPACE_FILE, WORKSPACE_VERSION, type WorkspaceRecord } from "./create.ts";
import {
  PRESETS_PATH,
  PRESETS_REV,
  ownedPresets,
  presetsRecordText,
  userPresets,
} from "./presets.ts";

/** The sentence shown when the chosen folder is a notebook. */
export const NOTEBOOK_FOLDER = "This folder is a notebook. Choose the folder that contains it.";

/** What a folder would need before it can be opened without a warning for missing files. */
export type FolderReport = {
  notebook: boolean;
  record: boolean;
  missing: readonly string[];
};

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function isRegularFile(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return info.isFile();
  } catch (error) {
    if (isEnoent(error)) return false;
    throw error;
  }
}

/**
 * The shape of a folder that might be opened.
 * `notebook` means `notebook.json` is a regular file at the root.
 * `record` means `.phereclus/workspace.json` is a regular file.
 * `missing` lists the paths that would be added, and no path that is already a file.
 */
export async function inspectFolder(root: string): Promise<FolderReport> {
  const notebook = await isRegularFile(join(root, NOTEBOOK_FILE));
  const record = await isRegularFile(join(root, WORKSPACE_DIR, WORKSPACE_FILE));
  const missing: string[] = [];
  if (!record) missing.push(`${WORKSPACE_DIR}/${WORKSPACE_FILE}`);
  for (const path of ownedPresets().keys()) {
    if (!(await isRegularFile(join(root, path)))) missing.push(path);
  }
  for (const path of userPresets().keys()) {
    if (!(await isRegularFile(join(root, path)))) missing.push(path);
  }
  if (!(await isRegularFile(join(root, PRESETS_PATH)))) missing.push(PRESETS_PATH);
  return { notebook, record, missing };
}

async function writeIfAbsent(root: string, path: string, text: string): Promise<void> {
  const file = join(root, path);
  await mkdir(dirname(file), { recursive: true });
  try {
    await writeFile(file, text, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (error instanceof Error && (error as NodeJS.ErrnoException).code === "EEXIST") return;
    throw error;
  }
}

/**
 * Add the workspace files that are missing.
 * An existing file is left as it is, including an `AGENTS.md` that is not the one Phereclus writes.
 * The title of a new record is the name of the directory.
 */
export async function normalizeWorkspace(root: string, now: Date): Promise<void> {
  const report = await inspectFolder(root);
  if (report.notebook) throw new Error(NOTEBOOK_FOLDER);
  const wanted = new Map<string, string>();
  if (report.missing.includes(`${WORKSPACE_DIR}/${WORKSPACE_FILE}`)) {
    const record: WorkspaceRecord = {
      version: WORKSPACE_VERSION,
      title: basename(root),
      created: now.toISOString(),
    };
    wanted.set(`${WORKSPACE_DIR}/${WORKSPACE_FILE}`, `${JSON.stringify(record, null, 2)}\n`);
  }
  const presets = ownedPresets();
  const user = userPresets();
  for (const path of report.missing) {
    const owned = presets.get(path);
    if (owned !== undefined) wanted.set(path, owned);
    const registry = user.get(path);
    if (registry !== undefined) wanted.set(path, registry);
    if (path === PRESETS_PATH) wanted.set(path, presetsRecordText(PRESETS_REV));
  }
  for (const [path, text] of wanted) {
    await writeIfAbsent(root, path, text);
  }
}
