/**
 * A new workspace.
 * The directory takes the folder name of the title, under the parent the person chose.
 * The workspace record stands in `.phereclus/`. The skills Phereclus owns stand in
 * `.agents/skills/phereclus/`, and `AGENTS.md` at the root registers them.
 * The person's own registry is `.agents/skills/user/AGENTS.md`.
 * `.phereclus/presets.json` records the revision of the files Phereclus owns.
 * No notebook is written.
 */

import { lstat, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { workspaceFolderName } from "../../src/grammar/folder-name.ts";
import {
  PRESETS_PATH,
  PRESETS_REV,
  USER_AGENTS_PATH,
  ownedPresets,
  presetsRecordText,
  userAgentsTemplate,
} from "./presets.ts";

export const WORKSPACE_DIR = ".phereclus";
export const WORKSPACE_FILE = "workspace.json";
export const WORKSPACE_VERSION = 1;

/** The record of a workspace, in `.phereclus/workspace.json`. */
export type WorkspaceRecord = { version: number; title: string; created: string };

/** The files a new workspace receives, by path from its root. */
export function workspaceFiles(record: WorkspaceRecord): ReadonlyMap<string, string> {
  const files = new Map<string, string>(ownedPresets());
  files.set(`${WORKSPACE_DIR}/${WORKSPACE_FILE}`, `${JSON.stringify(record, null, 2)}\n`);
  files.set(USER_AGENTS_PATH, userAgentsTemplate());
  files.set(PRESETS_PATH, presetsRecordText(PRESETS_REV));
  return files;
}

export type CreatedWorkspace =
  | { status: "created"; root: string; folder: string; title: string }
  | { status: "refused"; reason: string };

function refused(reason: string): CreatedWorkspace {
  return { status: "refused", reason };
}

async function emptyDirectory(path: string): Promise<boolean | null> {
  try {
    const stat = await lstat(path);
    if (!stat.isDirectory()) return false;
  } catch {
    return null;
  }
  return (await readdir(path)).length === 0;
}

/** Creates the workspace. An existing directory is used only when it is empty. */
export async function createWorkspace(parent: string, title: string, now: Date): Promise<CreatedWorkspace> {
  const shown = title.trim();
  if (shown === "") return refused("A workspace needs a title.");
  try {
    const stat = await lstat(parent);
    if (!stat.isDirectory()) return refused("The chosen place is not a folder.");
  } catch {
    return refused("The chosen place is not a folder.");
  }
  const folder = workspaceFolderName(shown);
  const root = join(parent, folder);
  const empty = await emptyDirectory(root);
  if (empty === false) {
    return refused(`A folder named "${folder}" already stands there and is not empty. Choose another place or another title.`);
  }
  if (empty === null) await mkdir(root);
  const record: WorkspaceRecord = { version: WORKSPACE_VERSION, title: shown, created: now.toISOString() };
  for (const [path, text] of workspaceFiles(record)) {
    const file = join(root, path);
    await mkdir(join(file, ".."), { recursive: true });
    await writeFile(file, text, { encoding: "utf8", flag: "wx" });
  }
  return { status: "created", root, folder, title: shown };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The title of a workspace. A folder without a readable record is named by its directory. */
export async function readWorkspaceTitle(root: string): Promise<string> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(root, WORKSPACE_DIR, WORKSPACE_FILE), "utf8"));
    if (isRecord(parsed) && typeof parsed.title === "string" && parsed.title.trim() !== "") return parsed.title;
  } catch {
    return basename(root);
  }
  return basename(root);
}
