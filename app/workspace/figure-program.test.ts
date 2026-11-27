/**
 * Compiling a program stored with a page.
 * The particle path on the figures page compiles. An import that leaves the
 * figure, and an import of a module the figure may not name, are refused.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { compileFigureProgram } from "./figure-program.ts";

const notebook = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/workspace/styleN0tebook0ddddddd");
const page = "aaaaaaaaaaaaaaaaaaaaa";
const src = "bbbbbbbbbbbbbbbbbbbbb";
const made: string[] = [];

async function scratch(source: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "figure-program-"));
  made.push(root);
  const dir = join(root, page, "figures", src);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.tsx"), source);
  return root;
}

afterEach(async () => {
  while (made.length > 0) {
    const root = made.pop();
    if (root) await rm(root, { recursive: true, force: true });
  }
});

describe("figure program", () => {
  test("the particle path on the figures page compiles", async () => {
    const compiled = await compileFigureProgram(notebook, "figuresPage00000ggggg", "particlePath00bbbbbbb");
    expect(compiled.script.length).toBeGreaterThan(0);
    expect(compiled.script).not.toContain("window.workspace");
    expect(compiled.css).toContain(".figure");
    expect(compiled.css).toContain("--particle-paper");
  });

  test("an import that leaves the figure is refused", async () => {
    const root = await scratch(`import secret from "../secret.ts";\nexport default function Figure() { return secret; }\n`);
    await expect(compileFigureProgram(root, page, src)).rejects.toThrow("Refused import.");
  });

  test("an import of fs is refused", async () => {
    const root = await scratch(`import { readFileSync } from "node:fs";\nexport default function Figure() { return readFileSync("x"); }\n`);
    await expect(compileFigureProgram(root, page, src)).rejects.toThrow("Refused import.");
  });

  test("a name that is not a figure is refused", async () => {
    await expect(compileFigureProgram(notebook, "figuresPage00000ggggg", "../secrets")).rejects.toThrow("Missing figure.");
  });
});
