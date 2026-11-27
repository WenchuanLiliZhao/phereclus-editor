/**
 * A new workspace: its directory, its record, and the files for agents.
 */

import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { createWorkspace, readWorkspaceTitle, workspaceFiles } from "./create.ts";
import { listNotebooks } from "./notebook-store.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-create-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const now = new Date("2026-11-21T12:00:00.000Z");

describe("createWorkspace", () => {
  test("names the directory from the title and writes the record and the agent files", async () => {
    const parent = await scratch();
    const created = await createWorkspace(parent, "  Field Notes  ", now);
    expect(created).toEqual({ status: "created", root: join(parent, "field-notes"), folder: "field-notes", title: "Field Notes" });
    const root = join(parent, "field-notes");
    const record: unknown = JSON.parse(await readFile(join(root, ".phereclus/workspace.json"), "utf8"));
    expect(record).toEqual({ version: 1, title: "Field Notes", created: "2026-11-21T12:00:00.000Z" });
    const agents = await readFile(join(root, "AGENTS.md"), "utf8");
    expect(agents).toContain(".agents/skills/phereclus/");
    expect(agents).toContain(".agents/skills/user/");
    expect(agents).toContain(".agents/rules/phereclus/");
    expect(agents).toContain(".agents/rules/user/");
    for (const name of ["workspace", "notebook", "page", "figures"]) {
      const path = `.agents/skills/phereclus/${name}/SKILL.md`;
      expect(agents).not.toContain(path);
      const skill = await readFile(join(root, path), "utf8");
      expect(skill.startsWith("---\n")).toBe(true);
      expect(skill).toContain(`name: phereclus-${name}`);
    }
    expect((await readdir(join(root, ".agents/skills/phereclus"))).sort()).toEqual(
      ["AGENTS.md", "figures", "notebook", "page", "workspace"].sort(),
    );
    expect(await readdir(join(root, ".agents/skills/user"))).toEqual(["AGENTS.md"]);
    expect(await readdir(join(root, ".agents/rules/phereclus"))).toEqual(["AGENTS.md"]);
    expect(await readdir(join(root, ".agents/rules/user"))).toEqual(["AGENTS.md"]);
    expect(await listNotebooks(root)).toEqual([]);
    expect(await readWorkspaceTitle(root)).toBe("Field Notes");
  });

  test("a title with no usable letter becomes the fallback directory", async () => {
    const parent = await scratch();
    const created = await createWorkspace(parent, "项目", now);
    expect(created.status === "created" && created.folder).toBe("workspace");
    expect(await readWorkspaceTitle(join(parent, "workspace"))).toBe("项目");
  });

  test("an empty directory of that name is used", async () => {
    const parent = await scratch();
    await mkdir(join(parent, "notes"));
    const created = await createWorkspace(parent, "Notes", now);
    expect(created.status).toBe("created");
  });

  test("a directory of that name that holds anything is refused and left alone", async () => {
    const parent = await scratch();
    await mkdir(join(parent, "notes"));
    await writeFile(join(parent, "notes", "keep.txt"), "keep");
    const created = await createWorkspace(parent, "Notes", now);
    expect(created.status).toBe("refused");
    expect(await readdir(join(parent, "notes"))).toEqual(["keep.txt"]);
  });

  test("a blank title and a missing parent are refused", async () => {
    const parent = await scratch();
    expect((await createWorkspace(parent, "   ", now)).status).toBe("refused");
    expect((await createWorkspace(join(parent, "missing"), "Notes", now)).status).toBe("refused");
  });

  test("the test workspace carries the files a new workspace receives", async () => {
    const fixture = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/workspace");
    const record: unknown = JSON.parse(await readFile(join(fixture, ".phereclus/workspace.json"), "utf8"));
    expect(record).toMatchObject({ version: 1, title: "Test workspace" });
    for (const [path, text] of workspaceFiles({ version: 1, title: "", created: "" })) {
      if (path.endsWith("/workspace.json")) continue;
      expect(await readFile(join(fixture, path), "utf8"), path).toBe(text);
    }
  });

  test("a folder without a record is named by its directory", async () => {
    const parent = await scratch();
    await mkdir(join(parent, "plain"));
    expect(await readWorkspaceTitle(join(parent, "plain"))).toBe("plain");
  });
});
