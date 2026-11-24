import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { listAssets, resolveAsset } from "./assets.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-assets-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("assets", () => {
  test("a folder without assets lists none", async () => {
    const root = await scratch();
    expect(await listAssets(root)).toEqual([]);
  });

  test("real directories are listed by name, and a file, a hidden directory, and a link are not", async () => {
    const root = await scratch();
    await mkdir(join(root, "assets", "zeta"), { recursive: true });
    await mkdir(join(root, "assets", "alpha"));
    await mkdir(join(root, "assets", ".hidden"));
    await writeFile(join(root, "assets", "notes.txt"), "no", "utf8");
    await symlink(join(root, "assets", "alpha"), join(root, "assets", "linked"));
    expect(await listAssets(root)).toEqual([{ id: "alpha" }, { id: "zeta" }]);
  });

  test("a symbolic assets directory is not a collection", async () => {
    const root = await scratch();
    const elsewhere = await scratch();
    await mkdir(join(elsewhere, "alpha"));
    await symlink(elsewhere, join(root, "assets"));
    expect(await listAssets(root)).toEqual([]);
  });

  test("the directory of one asset is canonical", async () => {
    const root = await scratch();
    await mkdir(join(root, "assets", "plates"), { recursive: true });
    expect(await resolveAsset(root, "plates")).toBe(join(await realpath(root), "assets", "plates"));
  });

  test("a name that leaves the directory is refused", async () => {
    const root = await scratch();
    await mkdir(join(root, "assets", "plates"), { recursive: true });
    await expect(resolveAsset(root, "..")).rejects.toThrow("Unknown asset.");
    await expect(resolveAsset(root, "plates/../plates")).rejects.toThrow("Unknown asset.");
    await expect(resolveAsset(root, "missing")).rejects.toThrow("Unknown asset.");
  });
});
