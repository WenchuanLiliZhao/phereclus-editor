/**
 * The workspaces the shell has opened, and the applications last chosen to open a directory.
 * The paths stand in `shell.json` in the application's own data directory, not in a workspace.
 * `workspace` is the one opened at launch. `recent` is that one and the ones before it, newest first.
 * A path that is no longer a directory is left out of the list. Launch still uses `workspace` alone,
 * so a vanished last folder does not open an older one in its place.
 * `openApp` is the choice for an asset directory. `openWorkspace` is the choice for the workspace directory.
 * Each is kept when the other changes, and both are kept when a workspace is remembered.
 */

import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SHELL_FILE = "shell.json";

/** How many opened folders the list keeps. */
export const RECENT_LIMIT = 8;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** Which directory a stored application opens. The two choices do not stand in for each other. */
export type OpenChoice = "asset" | "workspace";

type ShellFile = {
  workspace: string | null;
  recent: string[];
  openApp: string | null;
  openWorkspace: string | null;
};

function emptyShell(): ShellFile {
  return { workspace: null, recent: [], openApp: null, openWorkspace: null };
}

function choiceOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

async function readShell(dataDir: string): Promise<ShellFile> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(dataDir, SHELL_FILE), "utf8"));
    if (!isRecord(parsed)) return emptyShell();
    const workspace = typeof parsed.workspace === "string" && parsed.workspace !== "" ? parsed.workspace : null;
    const recent: string[] = [];
    if (Array.isArray(parsed.recent)) {
      for (const item of parsed.recent) {
        if (typeof item === "string" && item !== "" && !recent.includes(item)) recent.push(item);
      }
    }
    if (recent.length === 0 && workspace !== null) recent.push(workspace);
    return {
      workspace,
      recent,
      openApp: choiceOf(parsed.openApp),
      openWorkspace: choiceOf(parsed.openWorkspace),
    };
  } catch {
    return emptyShell();
  }
}

async function writeShell(dataDir: string, shell: ShellFile): Promise<void> {
  const record: { workspace?: string; recent: string[]; openApp?: string; openWorkspace?: string } = {
    recent: shell.recent,
  };
  if (shell.workspace !== null) record.workspace = shell.workspace;
  if (shell.openApp !== null) record.openApp = shell.openApp;
  if (shell.openWorkspace !== null) record.openWorkspace = shell.openWorkspace;
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, SHELL_FILE), `${JSON.stringify(record, null, 2)}\n`, "utf8");
}

async function directories(paths: readonly string[]): Promise<string[]> {
  const kept: string[] = [];
  for (const path of paths) {
    if (kept.includes(path)) continue;
    if (await isDirectory(path)) kept.push(path);
  }
  return kept;
}

/** The folder opened at launch. A missing file, a bad shape, or a path that is not a directory is none. */
export async function readRememberedWorkspace(dataDir: string): Promise<string | null> {
  const shell = await readShell(dataDir);
  if (shell.workspace === null) return null;
  return (await isDirectory(shell.workspace)) ? shell.workspace : null;
}

/** Folders opened before, newest first, without a path that is no longer a directory. */
export async function readRecentWorkspaces(dataDir: string): Promise<readonly string[]> {
  const shell = await readShell(dataDir);
  return (await directories(shell.recent)).slice(0, RECENT_LIMIT);
}

/** Records `root` as the folder to open next, and moves it to the front of the recent list. */
export async function rememberWorkspace(dataDir: string, root: string): Promise<void> {
  const shell = await readShell(dataDir);
  const recent = (await directories([root, ...shell.recent.filter((path) => path !== root)])).slice(0, RECENT_LIMIT);
  await writeShell(dataDir, {
    workspace: root,
    recent,
    openApp: shell.openApp,
    openWorkspace: shell.openWorkspace,
  });
}

/** The application last chosen for that kind of directory. A missing file or a blank value is none. */
export async function readOpenApp(dataDir: string, choice: OpenChoice): Promise<string | null> {
  const shell = await readShell(dataDir);
  return choice === "asset" ? shell.openApp : shell.openWorkspace;
}

/** Records the application chosen for that kind of directory, and leaves the other choice as it was. */
export async function rememberOpenApp(dataDir: string, choice: OpenChoice, app: string): Promise<void> {
  const shell = await readShell(dataDir);
  await writeShell(dataDir, {
    workspace: shell.workspace,
    recent: shell.recent,
    openApp: choice === "asset" ? app : shell.openApp,
    openWorkspace: choice === "workspace" ? app : shell.openWorkspace,
  });
}
