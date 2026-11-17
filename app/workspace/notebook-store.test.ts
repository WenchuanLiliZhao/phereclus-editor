import { mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { ENTITY_ID_LENGTH, ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import {
  BODY_FILE,
  BODY_VERSION,
  META_FILE,
  NOTEBOOK_FILE,
  SIDEBAR_FILE,
  TRASH_FILE,
} from "../contract.ts";
import { formatBody } from "./body.ts";
import { formatMeta } from "./meta.ts";
import { formatNotebook, newNotebook } from "./notebook.ts";
import { createNotebook, listNotebooks, resolveNotebook, updateNotebook } from "./notebook-store.ts";
import { formatSidebar, formatTrash } from "./sidebar.ts";

const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");
const createdEarly = earlier.toISOString();
const createdLate = "2026-11-14T01:00:00.000Z";
const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), "../../test-workspace");
const fieldId = "fieldN0tebook0aaaaaaa";
const sketchId = "sketchB00k0bbbbbbbbbb";
const marginId = "margin0Page0zzzzzzzzz";

function idOf(character: string): string {
  return character.repeat(ENTITY_ID_LENGTH);
}

async function withRoot(check: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-notebooks-"));
  try {
    await check(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function writeNotebook(
  root: string,
  id: string,
  title: string,
  created: string,
  updated: string,
): Promise<void> {
  await mkdir(join(root, id));
  await writeFile(join(root, id, NOTEBOOK_FILE), formatNotebook({ title, created, updated }), "utf8");
}

async function relativeFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  const walk = async (current: string, prefix: string): Promise<void> => {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const relativePath = prefix.length === 0 ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        await walk(join(current, entry.name), relativePath);
        continue;
      }
      found.push(relativePath);
    }
  };
  await walk(dir, "");
  found.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  return found;
}

describe("notebook store", () => {
  test("lists notebooks by creation and skips what is not a notebook", async () => {
    await withRoot(async (root) => {
      const early = idOf("z");
      const lateA = idOf("a");
      const lateM = idOf("m");
      const blank = idOf("b");
      const broken = idOf("c");
      const bare = idOf("d");
      const linked = idOf("y");
      const linkedFile = idOf("s");
      await writeNotebook(root, early, "Early", createdEarly, createdEarly);
      await writeNotebook(root, lateA, "Late", createdLate, createdLate);
      await writeNotebook(root, lateM, "Also", createdLate, createdLate);
      await writeNotebook(root, blank, "Blank", "", "");
      await mkdir(join(root, broken));
      await writeFile(join(root, broken, NOTEBOOK_FILE), "{", "utf8");
      await mkdir(join(root, bare));
      await writeFile(join(root, idOf("f")), "not a directory", "utf8");
      await mkdir(join(root, "not-a-notebook"));
      await writeFile(
        join(root, "not-a-notebook", NOTEBOOK_FILE),
        formatNotebook(newNotebook(earlier)),
        "utf8",
      );
      await mkdir(join(root, linkedFile));
      const loose = join(root, "loose-notebook.json");
      await writeFile(loose, formatNotebook(newNotebook(earlier)), "utf8");
      await symlink(loose, join(root, linkedFile, NOTEBOOK_FILE));

      await withRoot(async (outside) => {
        const target = join(outside, "target");
        await mkdir(target);
        await writeFile(join(target, NOTEBOOK_FILE), formatNotebook(newNotebook(earlier)), "utf8");
        await symlink(target, join(root, linked));
        expect(await listNotebooks(root)).toEqual([
          { id: early, title: "Early", created: createdEarly, updated: createdEarly },
          { id: lateA, title: "Late", created: createdLate, updated: createdLate },
          { id: lateM, title: "Also", created: createdLate, updated: createdLate },
          { id: blank, title: "Blank", created: "", updated: "" },
          { id: broken, title: "", created: "", updated: "" },
        ]);
      });
    });
  });

  test("lists no notebooks in a flat folder", async () => {
    await withRoot(async (root) => {
      const page = idOf("a");
      await mkdir(join(root, page));
      await writeFile(join(root, page, META_FILE), "{}\n", "utf8");
      await writeFile(join(root, page, BODY_FILE), "{}\n", "utf8");
      await writeFile(join(root, SIDEBAR_FILE), "{}\n", "utf8");
      await writeFile(join(root, TRASH_FILE), "{}\n", "utf8");
      expect(await listNotebooks(root)).toEqual([]);
    });
  });

  test("creates a notebook id and notebook.json", async () => {
    await withRoot(async (root) => {
      const created = await createNotebook(root, earlier);
      expect(created.id).toHaveLength(ENTITY_ID_LENGTH);
      expect(ENTITY_ID_PATTERN.test(created.id)).toBe(true);
      expect(await readdir(join(root, created.id))).toEqual([NOTEBOOK_FILE]);
      expect(await readFile(join(root, created.id, NOTEBOOK_FILE), "utf8")).toBe(
        formatNotebook(newNotebook(earlier)),
      );
      const canonical = await realpath(join(root, created.id));
      expect(await resolveNotebook(root, created.id)).toBe(canonical);
      expect(await resolveNotebook(`${root}/${created.id}/..`, created.id)).toBe(canonical);

      const again = await createNotebook(root, earlier);
      expect(again.id).not.toBe(created.id);
      const byId = [created.id, again.id].sort((left, right) =>
        left < right ? -1 : left > right ? 1 : 0,
      );
      expect((await listNotebooks(root)).map((item) => item.id)).toEqual(byId);
    });
  });

  test("stores a trimmed title and an empty title", async () => {
    await withRoot(async (root) => {
      const named = await createNotebook(root, earlier, "  Atlas  ");
      expect(await readdir(join(root, named.id))).toEqual([NOTEBOOK_FILE]);
      expect(await readFile(join(root, named.id, NOTEBOOK_FILE), "utf8")).toBe(
        formatNotebook({
          title: "Atlas",
          created: createdEarly,
          updated: createdEarly,
        }),
      );
      expect((await listNotebooks(root)).find((item) => item.id === named.id)?.title).toBe("Atlas");

      const blank = await createNotebook(root, earlier, "");
      expect(await readdir(join(root, blank.id))).toEqual([NOTEBOOK_FILE]);
      expect(await readFile(join(root, blank.id, NOTEBOOK_FILE), "utf8")).toBe(
        formatNotebook({
          title: "",
          created: createdEarly,
          updated: createdEarly,
        }),
      );
    });
  });

  test("rejects an unknown notebook", async () => {
    await withRoot(async (root) => {
      await expect(resolveNotebook(root, "..")).rejects.toThrow("Unknown notebook.");
      await expect(resolveNotebook(root, "short")).rejects.toThrow("Unknown notebook.");
      await expect(resolveNotebook(root, idOf("a"))).rejects.toThrow("Unknown notebook.");

      const fileId = idOf("b");
      await writeFile(join(root, fileId), "x", "utf8");
      await expect(resolveNotebook(root, fileId)).rejects.toThrow("Unknown notebook.");

      const bare = idOf("c");
      await mkdir(join(root, bare));
      await expect(resolveNotebook(root, bare)).rejects.toThrow("Unknown notebook.");

      const asDirectory = idOf("d");
      await mkdir(join(root, asDirectory, NOTEBOOK_FILE), { recursive: true });
      await expect(resolveNotebook(root, asDirectory)).rejects.toThrow("Unknown notebook.");

      const linkedJson = idOf("e");
      await mkdir(join(root, linkedJson));
      const loose = join(root, "loose.json");
      await writeFile(loose, formatNotebook(newNotebook(earlier)), "utf8");
      await symlink(loose, join(root, linkedJson, NOTEBOOK_FILE));
      await expect(resolveNotebook(root, linkedJson)).rejects.toThrow("Unknown notebook.");

      await withRoot(async (outside) => {
        const target = join(outside, idOf("f"));
        await mkdir(target);
        await writeFile(join(target, NOTEBOOK_FILE), formatNotebook(newNotebook(earlier)), "utf8");
        await symlink(target, join(root, idOf("f")));
        await expect(resolveNotebook(root, idOf("f"))).rejects.toThrow("Unknown notebook.");
      });

      await expect(updateNotebook(root, idOf("a"), { title: "Next" }, later)).rejects.toThrow(
        "Unknown notebook.",
      );
    });
  });

  test("trims a title and advances updated", async () => {
    await withRoot(async (root) => {
      const { id } = await createNotebook(root, earlier);
      const summary = await updateNotebook(root, id, { title: "  Field notes  " }, later);
      expect(summary).toEqual({
        id,
        title: "Field notes",
        created: createdEarly,
        updated: later.toISOString(),
      });
      expect(await readFile(join(root, id, NOTEBOOK_FILE), "utf8")).toBe(
        formatNotebook({
          title: "Field notes",
          created: createdEarly,
          updated: later.toISOString(),
        }),
      );
      const canonical = await realpath(join(root, id));
      await writeFile(join(root, id, NOTEBOOK_FILE), "{", "utf8");
      expect(await resolveNotebook(root, id)).toBe(canonical);
      await expect(updateNotebook(root, id, { title: "Next" }, later)).rejects.toThrow(
        "Unknown notebook.",
      );
      expect(await readFile(join(root, id, NOTEBOOK_FILE), "utf8")).toBe("{");
    });
  });

  test("lists the committed notebooks without writing", async () => {
    for (const id of [fieldId, sketchId, marginId]) {
      expect(id).toHaveLength(ENTITY_ID_LENGTH);
      expect(ENTITY_ID_PATTERN.test(id)).toBe(true);
    }
    const before = await relativeFiles(fixtureRoot);
    const field = await readFile(join(fixtureRoot, fieldId, NOTEBOOK_FILE), "utf8");
    const sketch = await readFile(join(fixtureRoot, sketchId, NOTEBOOK_FILE), "utf8");
    expect(await listNotebooks(fixtureRoot)).toEqual([
      {
        id: fieldId,
        title: "Field notes",
        created: "2026-11-13T01:00:00.000Z",
        updated: "2026-11-13T01:00:00.000Z",
      },
      {
        id: sketchId,
        title: "Sketchbook",
        created: "2026-11-14T01:00:00.000Z",
        updated: "2026-11-14T01:00:00.000Z",
      },
    ]);
    expect(await readFile(join(fixtureRoot, sketchId, marginId, META_FILE), "utf8")).toBe(
      formatMeta({
        title: "Margins",
        aliases: [],
        brief: "",
        deck: "",
        created: "2026-11-14T01:00:00.000Z",
        updated: "2026-11-14T01:00:00.000Z",
      }),
    );
    expect(await readFile(join(fixtureRoot, sketchId, marginId, BODY_FILE), "utf8")).toBe(
      formatBody({
        version: BODY_VERSION,
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Notes in the margin." }],
            },
          ],
        },
      }),
    );
    expect(await readFile(join(fixtureRoot, sketchId, SIDEBAR_FILE), "utf8")).toBe(
      formatSidebar([{ id: marginId, children: [] }]),
    );
    expect(await readFile(join(fixtureRoot, sketchId, TRASH_FILE), "utf8")).toBe(formatTrash([]));
    expect(field).toBe(
      formatNotebook({
        title: "Field notes",
        created: "2026-11-13T01:00:00.000Z",
        updated: "2026-11-13T01:00:00.000Z",
      }),
    );
    expect(sketch).toBe(
      formatNotebook({
        title: "Sketchbook",
        created: "2026-11-14T01:00:00.000Z",
        updated: "2026-11-14T01:00:00.000Z",
      }),
    );
    expect(await relativeFiles(fixtureRoot)).toEqual(before);
    expect(await readFile(join(fixtureRoot, fieldId, NOTEBOOK_FILE), "utf8")).toBe(field);
    expect(await readFile(join(fixtureRoot, sketchId, NOTEBOOK_FILE), "utf8")).toBe(sketch);
  });
});
