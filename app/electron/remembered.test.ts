/**
 * The workspace the shell opens at launch.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { readRememberedWorkspace, rememberWorkspace } from "./remembered.ts";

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
  });
});
