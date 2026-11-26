import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { defaultStatementNumbering } from "../../src/numbering/index.ts";
import { defaultNotation, defaultProofFace } from "../../src/notation/notation.ts";
import { SETTINGS_FILE } from "../contract.ts";
import { defaultWorkspaceSettings, formatWorkspaceSettings, parseWorkspaceSettings, readSettings, updateSettings } from "./settings.ts";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function root(): Promise<string> {
  const created = await mkdtemp(join(tmpdir(), "phereclus-settings-"));
  roots.push(created);
  return created;
}

describe("workspace settings", () => {
  test("a missing file is the default and is not written", async () => {
    const folder = await root();
    const read = await readSettings(folder);
    expect(read).toEqual(defaultWorkspaceSettings());
    await expect(readFile(join(folder, SETTINGS_FILE), "utf8")).rejects.toThrow();
  });

  test("a patch writes statements and notation, and a later patch keeps the other half", async () => {
    const folder = await root();
    const statements = { ...defaultStatementNumbering(), axiom: { relation: "page" as const } };
    const written = await updateSettings(folder, { statements });
    expect(written.statements.axiom).toEqual({ relation: "page" });
    expect(written.notation).toEqual(defaultNotation());
    const withForm = await updateSettings(folder, {
      notation: {
        ...defaultNotation(),
        forms: [{ id: "remark", label: "Remark", description: "A note.", ...defaultProofFace() }],
      },
    });
    expect(withForm.statements.axiom).toEqual({ relation: "page" });
    expect(withForm.notation.forms).toEqual([{ id: "remark", label: "Remark", description: "A note.", ...defaultProofFace() }]);
    expect(parseWorkspaceSettings(JSON.parse(await readFile(join(folder, SETTINGS_FILE), "utf8")))).toEqual(withForm);
  });

  test("a file that is not settings is read as the default", async () => {
    const folder = await root();
    await writeFile(join(folder, SETTINGS_FILE), "{}\n", "utf8");
    expect(await readSettings(folder)).toEqual(defaultWorkspaceSettings());
    expect(formatWorkspaceSettings(defaultWorkspaceSettings())).not.toContain("within");
    expect(formatWorkspaceSettings(defaultWorkspaceSettings())).toContain('"axiom"');
  });
});
