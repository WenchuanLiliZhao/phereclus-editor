/**
 * The workspace the shell opens at launch.
 * The path stands in `shell.json` in the application's own data directory, not in a workspace.
 * A path that is no longer a directory is forgotten.
 */

import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SHELL_FILE = "shell.json";

export async function readRememberedWorkspace(dataDir: string): Promise<string | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(dataDir, SHELL_FILE), "utf8"));
    if (typeof parsed !== "object" || parsed === null || !("workspace" in parsed)) return null;
    const root = parsed.workspace;
    if (typeof root !== "string" || root === "") return null;
    return (await lstat(root)).isDirectory() ? root : null;
  } catch {
    return null;
  }
}

export async function rememberWorkspace(dataDir: string, root: string): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, SHELL_FILE), `${JSON.stringify({ workspace: root }, null, 2)}\n`, "utf8");
}
