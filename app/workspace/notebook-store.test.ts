import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { ENTITY_ID_LENGTH, ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import { defaultNumbering, defaultStatementNumbering } from "../../src/numbering/index.ts";
import { defaultNotation } from "../../src/notation/notation.ts";
import {
  BODY_FILE,
  BODY_VERSION,
  META_FILE,
  NOTEBOOK_FILE,
  SIDEBAR_FILE,
} from "../contract.ts";
import { formatBody } from "./body.ts";
import { formatMeta } from "./meta.ts";
import { formatNotebook, newNotebook, parseNotebook } from "./notebook.ts";
import { createNotebook, deleteNotebook, listNotebooks, resolveNotebook, updateNotebook } from "./notebook-store.ts";
import { formatSidebar } from "./sidebar.ts";

const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");
const createdEarly = earlier.toISOString();
const createdLate = "2026-11-14T01:00:00.000Z";
const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/workspace");
const fieldId = "fieldN0tebook0aaaaaaa";
const sketchId = "sketchB00k0bbbbbbbbbb";
const curveId = "curveN0tebook0ccccccc";
const marginId = "margin0Page0zzzzzzzzz";

function idOf(character: string): string {
  return character.repeat(ENTITY_ID_LENGTH);
}

function storedMeta(title: string, created: string, updated: string) {
  return {
    title,
    created,
    updated,
    style: "mathematics" as const,
    numbering: defaultNumbering(),
    statements: defaultStatementNumbering(),
    notation: defaultNotation(),
  };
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
  await writeFile(join(root, id, NOTEBOOK_FILE), formatNotebook(storedMeta(title, created, updated)), "utf8");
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
          { id: early, ...storedMeta("Early", createdEarly, createdEarly) },
          { id: lateA, ...storedMeta("Late", createdLate, createdLate) },
          { id: lateM, ...storedMeta("Also", createdLate, createdLate) },
          { id: blank, ...storedMeta("Blank", "", "") },
          { id: broken, ...storedMeta("", "", "") },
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
      await writeFile(join(root, "extra.json"), "{}\n", "utf8");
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
        formatNotebook(storedMeta("Atlas", createdEarly, createdEarly)),
      );
      expect((await listNotebooks(root)).find((item) => item.id === named.id)?.title).toBe("Atlas");

      const blank = await createNotebook(root, earlier, "");
      expect(await readdir(join(root, blank.id))).toEqual([NOTEBOOK_FILE]);
      expect(await readFile(join(root, blank.id, NOTEBOOK_FILE), "utf8")).toBe(
        formatNotebook(storedMeta("", createdEarly, createdEarly)),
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
        ...storedMeta("Field notes", createdEarly, later.toISOString()),
      });
      expect(await readFile(join(root, id, NOTEBOOK_FILE), "utf8")).toBe(
        formatNotebook(storedMeta("Field notes", createdEarly, later.toISOString())),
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
    for (const id of [fieldId, sketchId, curveId, marginId]) {
      expect(id).toHaveLength(ENTITY_ID_LENGTH);
      expect(ENTITY_ID_PATTERN.test(id)).toBe(true);
    }
    const before = await relativeFiles(fixtureRoot);
    const field = await readFile(join(fixtureRoot, fieldId, NOTEBOOK_FILE), "utf8");
    const sketch = await readFile(join(fixtureRoot, sketchId, NOTEBOOK_FILE), "utf8");
    const curve = await readFile(join(fixtureRoot, curveId, NOTEBOOK_FILE), "utf8");
    const curveMeta = parseNotebook(curve);
    const playbookMeta = parseNotebook(await readFile(join(fixtureRoot, "9GrVaK50rXCKMmRhkFmqq", NOTEBOOK_FILE), "utf8"));
    expect(await listNotebooks(fixtureRoot)).toEqual([
      {
        id: fieldId,
        title: "Field notes",
        created: "2026-11-13T01:00:00.000Z",
        updated: "2026-11-13T01:00:00.000Z",
        style: "mathematics",
        numbering: defaultNumbering(),
        statements: defaultStatementNumbering(),
        notation: defaultNotation(),
      },
      {
        id: sketchId,
        title: "Sketchbook",
        created: "2026-11-14T01:00:00.000Z",
        updated: "2026-11-14T01:00:00.000Z",
        style: "mathematics",
        numbering: defaultNumbering(),
        statements: defaultStatementNumbering(),
        notation: defaultNotation(),
      },
      {
        id: curveId,
        title: "Curves and surfaces",
        created: "2026-11-15T01:00:00.000Z",
        updated: "2026-11-15T01:00:00.000Z",
        style: curveMeta.style,
        numbering: curveMeta.numbering,
        statements: curveMeta.statements,
        notation: curveMeta.notation,
      },
      {
        id: "styleN0tebook0ddddddd",
        title: "Styles",
        created: "2026-11-16T01:00:00.000Z",
        updated: "2026-11-26T12:01:07.939Z",
        style: "mathematics",
        numbering: defaultNumbering(),
        statements: defaultStatementNumbering(),
        notation: defaultNotation(),
      },
      {
        id: "9GrVaK50rXCKMmRhkFmqq",
        title: "UI/UX Design Playbook",
        created: "2026-11-21T11:49:15.609Z",
        updated: "2026-11-22T11:49:54.669Z",
        style: playbookMeta.style,
        numbering: playbookMeta.numbering,
        statements: playbookMeta.statements,
        notation: playbookMeta.notation,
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
    expect(field).toBe(
      '{\n  "title": "Field notes",\n  "created": "2026-11-13T01:00:00.000Z",\n  "updated": "2026-11-13T01:00:00.000Z"\n}\n',
    );
    expect(sketch).toBe(
      '{\n  "title": "Sketchbook",\n  "created": "2026-11-14T01:00:00.000Z",\n  "updated": "2026-11-14T01:00:00.000Z"\n}\n',
    );
    expect(await relativeFiles(fixtureRoot)).toEqual(before);
    expect(await readFile(join(fixtureRoot, fieldId, NOTEBOOK_FILE), "utf8")).toBe(field);
    expect(await readFile(join(fixtureRoot, sketchId, NOTEBOOK_FILE), "utf8")).toBe(sketch);
    expect(await readFile(join(fixtureRoot, curveId, NOTEBOOK_FILE), "utf8")).toBe(curve);
  });

  test("moves one notebook directory and leaves the others", async () => {
    await withRoot(async (root) => {
      const kept = await createNotebook(root, earlier);
      const gone = await createNotebook(root, later);
      const sink = join(root, "parked");
      await mkdir(sink);
      const directory = await realpath(join(root, gone.id));
      const moved: string[] = [];
      await deleteNotebook(root, gone.id, async (path) => {
        moved.push(path);
        await rename(path, join(sink, basename(path)));
      });
      expect(moved).toEqual([directory]);
      expect(await readdir(sink)).toEqual([gone.id]);
      expect((await listNotebooks(root)).map((notebook) => notebook.id)).toEqual([kept.id]);
    });
  });

  test("refuses an unknown notebook and moves nothing", async () => {
    await withRoot(async (root) => {
      const kept = await createNotebook(root, earlier);
      const moved: string[] = [];
      await expect(
        deleteNotebook(root, idOf("z"), async (path) => {
          moved.push(path);
        }),
      ).rejects.toThrow("Unknown notebook.");
      expect(moved).toEqual([]);
      expect((await listNotebooks(root)).map((notebook) => notebook.id)).toEqual([kept.id]);
    });
  });
});
