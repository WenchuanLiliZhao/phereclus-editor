/**
 * The presets command. It reports, and it refreshes only what it can replace safely.
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { presetsCommand } from "./presets-cli.ts";
import { PRESETS_REV, ownedPresets } from "./presets.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-presets-cli-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  vi.restoreAllMocks();
});

describe("presetsCommand", () => {
  test("a missing folder and a missing argument are refused", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await presetsCommand([])).toBe(2);
    expect(error).toHaveBeenCalledWith("Usage: npm run presets -- <workspace> [--check]");
    expect(await presetsCommand([join(tmpdir(), "missing-phereclus-workspace")])).toBe(2);
  });

  test("--check prints the report and changes nothing", async () => {
    const root = await scratch();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await presetsCommand([root, "--check"])).toBe(1);
    expect(log.mock.calls[0]?.[0]).toContain("missing\tAGENTS.md");
    await expect(readFile(join(root, "AGENTS.md"), "utf8")).rejects.toThrow();
  });

  test("a run adds a missing file and leaves a changed file", async () => {
    const root = await scratch();
    await writeFile(join(root, "AGENTS.md"), "not the template\n");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await presetsCommand([root])).toBe(1);
    expect(await readFile(join(root, "AGENTS.md"), "utf8")).toBe("not the template\n");
    const skill = ".agents/skills/phereclus/figures/SKILL.md";
    expect(await readFile(join(root, skill), "utf8")).toBe(ownedPresets().get(skill));
    const record: unknown = JSON.parse(await readFile(join(root, ".phereclus/presets.json"), "utf8"));
    expect(record).toEqual({ rev: PRESETS_REV });
    expect(await presetsCommand(["--check", root])).toBe(1);
  });
});
