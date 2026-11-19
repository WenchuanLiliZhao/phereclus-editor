import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { defaultNumbering, defaultStatementNumbering } from "../../src/numbering/index.ts";
import { defaultNotation } from "../../src/notation/notation.ts";
import { BODY_VERSION, INTRO_FILE, NOTEBOOK_FILE, type BodyFile } from "../contract.ts";
import { formatBody, newBody } from "./body.ts";
import { readIntro, writeIntro } from "./intro.ts";
import { createNotebook, updateNotebook } from "./notebook-store.ts";
import { parseNotebook } from "./notebook.ts";

const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");

async function withRoot(check: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-intro-"));
  try {
    await check(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe("notebook introduction", () => {
  test("reads a missing introduction as an empty document and creates no file", async () => {
    await withRoot(async (root) => {
      const { id } = await createNotebook(root, earlier, "Field notes");
      const before = await readFile(join(root, id, NOTEBOOK_FILE), "utf8");
      expect(await readIntro(root, id)).toEqual(newBody());
      expect(await readdir(join(root, id))).toEqual([NOTEBOOK_FILE]);
      expect(await readFile(join(root, id, NOTEBOOK_FILE), "utf8")).toBe(before);
    });
  });

  test("writes an introduction and reads it back without changing the title", async () => {
    await withRoot(async (root) => {
      const { id } = await createNotebook(root, earlier, "Field notes");
      const numbering = { ...defaultNumbering(), enabled: true };
      await updateNotebook(root, id, { numbering }, earlier);
      const body: BodyFile = {
        version: BODY_VERSION,
        doc: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }],
        },
      };
      const summary = await writeIntro(root, id, body, later);
      expect(summary).toEqual({
        id,
        title: "Field notes",
        created: earlier.toISOString(),
        updated: later.toISOString(),
        style: "mathematics",
        numbering,
        statements: defaultStatementNumbering(),
        notation: defaultNotation(),
      });
      expect(await readIntro(root, id)).toEqual(body);
      expect(await readFile(join(root, id, INTRO_FILE), "utf8")).toBe(formatBody(body));
      const meta = parseNotebook(await readFile(join(root, id, NOTEBOOK_FILE), "utf8"));
      expect(meta.title).toBe("Field notes");
      expect(meta.created).toBe(earlier.toISOString());
      expect(meta.updated).toBe(later.toISOString());
      expect(meta.style).toBe("mathematics");
      expect(meta.numbering).toEqual(numbering);
      expect((await readdir(join(root, id))).sort()).toEqual([INTRO_FILE, NOTEBOOK_FILE]);
    });
  });

  test("rejects an introduction this editor cannot store", async () => {
    await withRoot(async (root) => {
      const { id } = await createNotebook(root, earlier, "Field notes");
      const before = await readFile(join(root, id, NOTEBOOK_FILE), "utf8");
      await expect(
        writeIntro(root, id, { version: 2, doc: { type: "doc" } } as unknown as BodyFile, later),
      ).rejects.toThrow("Unsupported body version.");
      await expect(
        writeIntro(root, id, { version: BODY_VERSION, doc: { type: "paragraph" } } as BodyFile, later),
      ).rejects.toThrow("Invalid body.");
      expect(await readdir(join(root, id))).toEqual([NOTEBOOK_FILE]);
      expect(await readFile(join(root, id, NOTEBOOK_FILE), "utf8")).toBe(before);
      await writeFile(join(root, id, INTRO_FILE), "{\n", "utf8");
      await expect(readIntro(root, id)).rejects.toThrow("Invalid body.");
      await writeFile(
        join(root, id, INTRO_FILE),
        `${JSON.stringify({ version: 2, doc: { type: "doc" } })}\n`,
        "utf8",
      );
      await expect(readIntro(root, id)).rejects.toThrow("Unsupported body version.");
    });
  });

  test("creates a notebook directory that holds only notebook.json", async () => {
    await withRoot(async (root) => {
      const { id } = await createNotebook(root, earlier);
      expect(await readdir(join(root, id))).toEqual([NOTEBOOK_FILE]);
    });
  });
});
