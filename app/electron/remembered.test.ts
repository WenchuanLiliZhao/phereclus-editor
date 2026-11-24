/**
 * The workspace the shell opens at launch.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  RECENT_LIMIT,
  readOpenApp,
  readRecentWorkspaces,
  readRememberedWorkspace,
  rememberOpenApp,
  rememberWorkspace,
} from "./remembered.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-shell-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("remembered workspace", () => {
  test("a remembered directory is read back", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await rememberWorkspace(data, workspace);
    expect(await readRememberedWorkspace(data)).toBe(workspace);
  });

  test("nothing remembered, a malformed file, and a vanished directory read as none", async () => {
    const data = await scratch();
    expect(await readRememberedWorkspace(data)).toBeNull();
    await writeFile(join(data, "shell.json"), "{", "utf8");
    expect(await readRememberedWorkspace(data)).toBeNull();
    await rememberWorkspace(data, join(data, "gone"));
    expect(await readRememberedWorkspace(data)).toBeNull();
    expect(await readRecentWorkspaces(data)).toEqual([]);
  });

  test("the newest directory stands first, and opening it again moves it there", async () => {
    const data = await scratch();
    const older = join(await scratch(), "older");
    const newer = join(await scratch(), "newer");
    await mkdir(older);
    await mkdir(newer);
    await rememberWorkspace(data, older);
    await rememberWorkspace(data, newer);
    expect(await readRememberedWorkspace(data)).toBe(newer);
    expect(await readRecentWorkspaces(data)).toEqual([newer, older]);
    await rememberWorkspace(data, older);
    expect(await readRememberedWorkspace(data)).toBe(older);
    expect(await readRecentWorkspaces(data)).toEqual([older, newer]);
  });

  test("a file that names only the launch folder still lists that folder", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await writeFile(join(data, "shell.json"), `${JSON.stringify({ workspace }, null, 2)}\n`, "utf8");
    expect(await readRecentWorkspaces(data)).toEqual([workspace]);
  });

  test("the list keeps the newest directories and drops one that is no longer there", async () => {
    const data = await scratch();
    const paths: string[] = [];
    for (let index = 0; index < RECENT_LIMIT + 1; index += 1) {
      const workspace = join(await scratch(), `notes-${index}`);
      await mkdir(workspace);
      paths.push(workspace);
      await rememberWorkspace(data, workspace);
    }
    const newestFirst = [...paths].reverse();
    expect(await readRecentWorkspaces(data)).toEqual(newestFirst.slice(0, RECENT_LIMIT));
    await rm(paths[paths.length - 1]!, { recursive: true });
    expect(await readRememberedWorkspace(data)).toBeNull();
    expect(await readRecentWorkspaces(data)).toEqual(newestFirst.slice(1, RECENT_LIMIT));
  });

  test("each directory keeps its own application, and remembering a workspace keeps both", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await rememberOpenApp(data, "asset", "cursor");
    await rememberOpenApp(data, "workspace", "ghostty");
    await rememberWorkspace(data, workspace);
    expect(await readOpenApp(data, "asset")).toBe("cursor");
    expect(await readOpenApp(data, "workspace")).toBe("ghostty");
    expect(await readRememberedWorkspace(data)).toBe(workspace);
    await rememberOpenApp(data, "asset", "finder");
    expect(await readOpenApp(data, "asset")).toBe("finder");
    expect(await readOpenApp(data, "workspace")).toBe("ghostty");
    await rememberOpenApp(data, "workspace", "warp");
    expect(await readOpenApp(data, "asset")).toBe("finder");
    expect(await readOpenApp(data, "workspace")).toBe("warp");
    expect(await readRememberedWorkspace(data)).toBe(workspace);
    expect(await readRecentWorkspaces(data)).toEqual([workspace]);
  });
});
