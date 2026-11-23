/**
 * A folder opened as a workspace. Missing files are added. Existing files stay.
 */

import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { NOTEBOOK_FILE } from "../contract.ts";
import { inspectFolder, normalizeWorkspace, NOTEBOOK_FOLDER } from "./open.ts";
import { inspectPresets, ownedPresets } from "./presets.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-open-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const now = new Date("2026-11-23T02:00:00.000Z");

describe("inspectFolder", () => {
  test("a notebook directory is recognized and is not filled in", async () => {
    const root = await scratch();
    await writeFile(join(root, NOTEBOOK_FILE), "{}\n");
    await writeFile(join(root, "keep.txt"), "keep");
    const report = await inspectFolder(root);
    expect(report.notebook).toBe(true);
    await expect(normalizeWorkspace(root, now)).rejects.toThrow(NOTEBOOK_FOLDER);
    expect((await readdir(root)).sort()).toEqual(["keep.txt", NOTEBOOK_FILE].sort());
  });
});

describe("normalizeWorkspace", () => {
  test("an empty folder gains a record and the files Phereclus writes", async () => {
    const root = await scratch();
    const before = await inspectFolder(root);
    expect(before.record).toBe(false);
    expect(before.missing.length).toBeGreaterThan(0);
    await normalizeWorkspace(root, now);
    const record: unknown = JSON.parse(await readFile(join(root, ".phereclus/workspace.json"), "utf8"));
    expect(record).toEqual({ version: 1, title: basename(root), created: "2026-11-23T02:00:00.000Z" });
    const after = await inspectFolder(root);
    expect(after.missing).toEqual([]);
    expect(after.record).toBe(true);
    const presets = await inspectPresets(root);
    expect(presets.newer).toBe(false);
    expect(presets.files.every((file) => file.state === "current")).toBe(true);
  });

  test("an existing file is left as it is, including an unrelated AGENTS.md", async () => {
    const root = await scratch();
    const unrelated = "# Not Phereclus\n\nThis registry belongs to the folder.\n";
    await writeFile(join(root, "AGENTS.md"), unrelated);
    await writeFile(join(root, "keep.txt"), "keep");
    await mkdir(join(root, ".phereclus"), { recursive: true });
    await writeFile(join(root, ".phereclus/workspace.json"), '{"version":1,"title":"Kept","created":"2026-11-01T00:00:00.000Z"}\n');
    await normalizeWorkspace(root, now);
    expect(await readFile(join(root, "AGENTS.md"), "utf8")).toBe(unrelated);
    expect(await readFile(join(root, "keep.txt"), "utf8")).toBe("keep");
    expect(await readFile(join(root, ".phereclus/workspace.json"), "utf8")).toContain('"title":"Kept"');
    const report = await inspectPresets(root);
    expect(report.files.find((file) => file.name === "AGENTS.md")?.state).toBe("modified");
    expect(report.files.filter((file) => file.name !== "AGENTS.md").every((file) => file.state === "current")).toBe(true);
    expect(ownedPresets().has("AGENTS.md")).toBe(true);
  });
});
