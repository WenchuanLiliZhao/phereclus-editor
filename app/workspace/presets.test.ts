/**
 * The revision of the files Phereclus owns: missing, current, out of date, and changed.
 */

import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  PRESET_HISTORY,
  PRESETS_PATH,
  PRESETS_REV,
  USER_AGENTS_PATH,
  USER_RULES_PATH,
  inspectPresets,
  ownedPresets,
  refreshPresets,
  userAgentsTemplate,
  userRulesTemplate,
  userSkillRows,
} from "./presets.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-presets-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/** `AGENTS.md` at revision 1, before the person's registry moved. */
const REV1_AGENTS = "# Phereclus workspace\n\nThis folder is a Phereclus workspace. Its notebooks are directories at this root, and `.phereclus/workspace.json` holds its title. Before reading or changing a file here, read the skill that covers the task.\n\n## Skills\n\n| Skill | Use it to |\n| --- | --- |\n| `.agents/skills/phereclus/workspace/SKILL.md` | Know what stands at this root, find a notebook, draw an id. |\n| `.agents/skills/phereclus/notebook/SKILL.md` | Read a notebook: its contents, its introduction, the order of its pages. |\n| `.agents/skills/phereclus/page/SKILL.md` | Read or change one page. |\n| `.agents/skills/phereclus/figures/SKILL.md` | Add or change a figure, and know where its files stand. |\n\n## User skills\n\nPhereclus owns `.agents/skills/phereclus/` and may replace it. Do not change anything there. Add a skill as `.agents/skills/user/<name>/SKILL.md`, and register it in the table below.\n\n| Skill | Use it to |\n| --- | --- |\n";

const USER_ROW = "| `.agents/skills/user/notes/SKILL.md` | Keep notes. |";

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function writeOwned(root: string, textFor: (name: string, text: string) => string): Promise<void> {
  for (const [name, text] of ownedPresets()) {
    const file = join(root, name);
    await mkdir(join(file, ".."), { recursive: true });
    await writeFile(file, textFor(name, text), "utf8");
  }
}

describe("preset history", () => {
  test("the recorded revision matches the templates, and revision 1 is the old registry", () => {
    const current = PRESET_HISTORY.find((entry) => entry.rev === PRESETS_REV);
    expect(current).toBeDefined();
    if (current === undefined) return;
    for (const [name, text] of ownedPresets()) {
      expect(current.sha256[name], name).toBe(sha256(text));
    }
    const first = PRESET_HISTORY.find((entry) => entry.rev === 1);
    expect(first?.sha256["AGENTS.md"]).toBe(sha256(REV1_AGENTS));
    expect(sha256(REV1_AGENTS)).not.toBe(current.sha256["AGENTS.md"]);
  });

  test("an older registry yields the rows the person added, and the current file yields none", () => {
    expect(userSkillRows(REV1_AGENTS)).toEqual([]);
    expect(userSkillRows(`${REV1_AGENTS}${USER_ROW}\n`)).toEqual([USER_ROW]);
    const current = ownedPresets().get("AGENTS.md") ?? "";
    expect(userSkillRows(current)).toEqual([]);
  });
});

describe("inspectPresets", () => {
  test("a folder with no files is missing, and a refresh makes it current", async () => {
    const root = await scratch();
    const before = await inspectPresets(root);
    expect(before.newer).toBe(false);
    expect(before.files.every((file) => file.state === "missing")).toBe(true);
    const after = await refreshPresets(root);
    expect(after.files.every((file) => file.state === "current")).toBe(true);
    expect(await readFile(join(root, USER_AGENTS_PATH), "utf8")).toBe(userAgentsTemplate());
    expect(await readFile(join(root, USER_RULES_PATH), "utf8")).toBe(userRulesTemplate());
    expect(JSON.parse(await readFile(join(root, PRESETS_PATH), "utf8"))).toEqual({ rev: PRESETS_REV });
  });

  test("a file that matches an older revision is out of date, and one that matches none is changed", async () => {
    const root = await scratch();
    await writeOwned(root, (name, text) => (name === "AGENTS.md" ? REV1_AGENTS : text));
    const outdated = await inspectPresets(root);
    expect(outdated.files.find((file) => file.name === "AGENTS.md")?.state).toBe("outdated");
    expect(outdated.files.find((file) => file.name.endsWith("figures/SKILL.md"))?.state).toBe("current");

    await writeFile(join(root, "AGENTS.md"), `${REV1_AGENTS}A note of my own.\n`, "utf8");
    const modified = await inspectPresets(root);
    expect(modified.files.find((file) => file.name === "AGENTS.md")?.state).toBe("modified");

    await rm(join(root, ".agents/skills/phereclus/figures/SKILL.md"));
    const missing = await inspectPresets(root);
    expect(missing.files.find((file) => file.name.endsWith("figures/SKILL.md"))?.state).toBe("missing");
  });

  test("a later revision is newer, and a refresh does not write", async () => {
    const root = await scratch();
    await writeOwned(root, (_name, text) => text);
    await mkdir(join(root, ".phereclus"), { recursive: true });
    await writeFile(join(root, PRESETS_PATH), `${JSON.stringify({ rev: PRESETS_REV + 1 }, null, 2)}\n`, "utf8");
    await rm(join(root, ".agents/skills/phereclus/page/SKILL.md"));
    const report = await inspectPresets(root);
    expect(report.newer).toBe(true);
    const after = await refreshPresets(root, async () => {
      throw new Error("A later revision is not moved to the Trash.");
    });
    expect(after.newer).toBe(true);
    await expect(readFile(join(root, ".agents/skills/phereclus/page/SKILL.md"), "utf8")).rejects.toThrow();
  });
});

describe("refreshPresets", () => {
  test("an out-of-date file is replaced, and a changed file is left unless a trash is given", async () => {
    const root = await scratch();
    await writeOwned(root, (name, text) => (name === "AGENTS.md" ? `${REV1_AGENTS}${USER_ROW}\n` : text));
    const kept = await refreshPresets(root);
    expect(kept.files.find((file) => file.name === "AGENTS.md")?.state).toBe("modified");
    expect(await readFile(join(root, "AGENTS.md"), "utf8")).toContain(USER_ROW);
    expect(await readFile(join(root, USER_AGENTS_PATH), "utf8")).toContain(USER_ROW);

    const trashed: string[] = [];
    const after = await refreshPresets(root, async (path) => {
      trashed.push(path);
      await rm(path);
    });
    expect(trashed).toEqual([join(root, "AGENTS.md")]);
    expect(after.files.every((file) => file.state === "current")).toBe(true);
    expect(await readFile(join(root, "AGENTS.md"), "utf8")).toBe(ownedPresets().get("AGENTS.md"));
    const registry = await readFile(join(root, USER_AGENTS_PATH), "utf8");
    expect(registry).toContain(USER_ROW);
    expect(registry.indexOf(USER_ROW)).toBe(registry.lastIndexOf(USER_ROW));
  });

  test("an exact older registry is replaced without being moved aside", async () => {
    const root = await scratch();
    await writeOwned(root, (name, text) => (name === "AGENTS.md" ? REV1_AGENTS : text));
    const trashed: string[] = [];
    const after = await refreshPresets(root, async (path) => {
      trashed.push(path);
    });
    expect(trashed).toEqual([]);
    expect(after.files.find((file) => file.name === "AGENTS.md")?.state).toBe("current");
    expect(await readFile(join(root, USER_AGENTS_PATH), "utf8")).toBe(userAgentsTemplate());
    expect(await readFile(join(root, USER_RULES_PATH), "utf8")).toBe(userRulesTemplate());
    await writeFile(join(root, USER_RULES_PATH), "# Mine\n");
    await refreshPresets(root, async () => {
      throw new Error("A person's rule registry is not moved to the Trash.");
    });
    expect(await readFile(join(root, USER_RULES_PATH), "utf8")).toBe("# Mine\n");
  });
});
