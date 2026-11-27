import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { ENTITY_ID_LENGTH, ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import {
  BODY_FILE,
  BODY_VERSION,
  META_FILE,
  SIDEBAR_FILE,
  type BodyFile,
} from "../contract.ts";
import { formatBody, newBody } from "./body.ts";
import { formatMeta, newMeta } from "./meta.ts";
import {
  createPage,
  deletePage,
  listTree,
  movePage,
  readBody,
  readMeta,
  releaseStoredTrash,
  updateMeta,
  writeBody,
  type TrashItem,
} from "./node-store.ts";
import { formatSidebar } from "./sidebar.ts";

const homeId = "Wk3mN8pQ_1aBcDeFgHiJx";
const draftId = "draftPage0yyyyyyyyyyy";
const notesId = "n0tesPage0xxxxxxxxxxx";
const fixtureRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../fixtures/workspace/fieldN0tebook0aaaaaaa",
);
const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");

function idOf(character: string): string {
  return character.repeat(ENTITY_ID_LENGTH);
}

async function withRoot(check: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-workspace-"));
  try {
    await check(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function writeNode(dir: string, id: string, title: string): Promise<void> {
  const pageDir = join(dir, id);
  await mkdir(pageDir);
  const meta = { ...newMeta(earlier), title };
  await writeFile(join(pageDir, META_FILE), formatMeta(meta), "utf8");
  await writeFile(
    join(pageDir, BODY_FILE),
    formatBody({
      version: BODY_VERSION,
      doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: title }] }] },
    }),
    "utf8",
  );
}

async function park(root: string): Promise<{ sink: string; trash: TrashItem }> {
  const sink = join(root, "parked");
  await mkdir(sink);
  return {
    sink,
    trash: async (path) => {
      await rename(path, join(sink, basename(path)));
    },
  };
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

describe("node store", () => {
  test("creates a page at the root and under a parent", async () => {
    await withRoot(async (root) => {
      const parent = await createPage(root, null, earlier);
      expect(parent.title).toBe("");
      expect(ENTITY_ID_PATTERN.test(parent.id)).toBe(true);
      const child = await createPage(root, parent.id, earlier);
      expect((await listTree(root)).tree).toEqual([
        { id: parent.id, title: "", children: [{ id: child.id, title: "", children: [] }] },
      ]);
      expect(await readFile(join(root, parent.id, BODY_FILE), "utf8")).toBe(formatBody(newBody()));
      expect(await readFile(join(root, parent.id, META_FILE), "utf8")).toBe(
        formatMeta(newMeta(earlier)),
      );
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe(
        formatSidebar([
          { id: parent.id, children: [{ id: child.id, children: [] }] },
        ]),
      );
    });
  });

  test("appends a created page after recorded siblings and after an unlisted node", async () => {
    await withRoot(async (root) => {
      const early = idOf("m");
      const middle = idOf("a");
      await writeNode(root, early, "Early");
      await writeNode(root, middle, "Middle");
      await writeFile(
        join(root, SIDEBAR_FILE),
        formatSidebar([
          { id: early, children: [] },
          { id: middle, children: [] },
        ]),
        "utf8",
      );
      const created = await createPage(root, null, earlier);
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([early, middle, created.id]);

      const late = idOf("z");
      await writeNode(root, late, "Late");
      const appended = await createPage(root, null, earlier);
      const ids = (await listTree(root)).tree.map((node) => node.id);
      expect(ids[ids.length - 1]).toBe(appended.id);
      expect(ids.indexOf(late)).toBeLessThan(ids.indexOf(appended.id));
    });
  });

  test("writes a body without renaming the page, and advances updated", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      expect(await readBody(root, page.id)).toEqual(newBody());
      const body: BodyFile = {
        version: BODY_VERSION,
        doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] },
      };
      const meta = await writeBody(root, page.id, body, later);
      expect(meta.created).toBe(earlier.toISOString());
      expect(meta.updated).toBe(later.toISOString());
      expect(meta.title).toBe("");
      expect(await readBody(root, page.id)).toEqual(body);
      expect((await listTree(root)).tree).toEqual([{ id: page.id, title: "", children: [] }]);
      expect(await readMeta(root, page.id)).toEqual(meta);
    });
  });

  test("rejects a body this editor cannot store", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      await expect(
        writeBody(root, page.id, { version: 2, doc: { type: "doc" } } as unknown as BodyFile),
      ).rejects.toThrow("Unsupported body version.");
      await expect(
        writeBody(root, page.id, { version: BODY_VERSION, doc: { type: "paragraph" } } as BodyFile),
      ).rejects.toThrow("Invalid body.");
      expect(await readBody(root, page.id)).toEqual(newBody());
    });
  });

  test("normalizes a title and aliases", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      const meta = await updateMeta(
        root,
        page.id,
        { title: "  Home  ", aliases: [" a ", "", "a", " b "] },
        later,
      );
      expect(meta).toEqual({
        title: "Home",
        aliases: ["a", "b"],
        brief: "",
        deck: "",
        created: earlier.toISOString(),
        updated: later.toISOString(),
      });
      expect((await listTree(root)).tree[0]?.title).toBe("Home");
    });
  });

  test("rejects a change when the metadata cannot be read", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      await writeFile(join(root, page.id, META_FILE), "{", "utf8");
      expect((await listTree(root)).tree).toEqual([{ id: page.id, title: "Untitled", children: [] }]);
      await expect(updateMeta(root, page.id, { title: "Home" })).rejects.toThrow("Invalid metadata.");
      await expect(writeBody(root, page.id, newBody())).rejects.toThrow("Invalid metadata.");
    });
  });

  test("reorders siblings and appends an index past the end", async () => {
    await withRoot(async (root) => {
      const first = await createPage(root, null, earlier);
      const second = await createPage(root, null, earlier);
      const third = await createPage(root, null, earlier);
      await movePage(root, { id: third.id, parentId: null, index: 0 });
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([
        third.id,
        first.id,
        second.id,
      ]);
      await movePage(root, { id: third.id, parentId: null, index: 9 });
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([
        first.id,
        second.id,
        third.id,
      ]);
    });
  });

  test("moves a node to the root and under another node, with its children", async () => {
    await withRoot(async (root) => {
      const home = await createPage(root, null, earlier);
      const notes = await createPage(root, null, earlier);
      const draft = await createPage(root, home.id, earlier);
      await movePage(root, { id: draft.id, parentId: null, index: 1 });
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([home.id, draft.id, notes.id]);
      await movePage(root, { id: home.id, parentId: notes.id, index: 0 });
      await movePage(root, { id: draft.id, parentId: home.id, index: 0 });
      expect((await listTree(root)).tree).toEqual([
        {
          id: notes.id,
          title: "",
          children: [
            { id: home.id, title: "", children: [{ id: draft.id, title: "", children: [] }] },
          ],
        },
      ]);
      const sidebar = await readFile(join(root, SIDEBAR_FILE), "utf8");
      expect(sidebar).toBe(
        formatSidebar([
          {
            id: notes.id,
            children: [
              { id: home.id, children: [{ id: draft.id, children: [] }] },
            ],
          },
        ]),
      );
    });
  });

  test("rejects an unknown page and does not create one", async () => {
    await withRoot(async (root) => {
      const missing = idOf("z");
      await expect(readBody(root, "..")).rejects.toThrow("Unknown page.");
      await expect(writeBody(root, "..", newBody())).rejects.toThrow("Unknown page.");
      await expect(createPage(root, "..")).rejects.toThrow("Unknown page.");
      await expect(readMeta(root, missing)).rejects.toThrow("Unknown page.");
      await expect(updateMeta(root, missing, { title: "Home" })).rejects.toThrow("Unknown page.");
      await expect(movePage(root, { id: missing, parentId: null, index: 0 })).rejects.toThrow(
        "Unknown page.",
      );
      const moved: string[] = [];
      await expect(
        deletePage(root, missing, async (path) => {
          moved.push(path);
        }),
      ).rejects.toThrow("Unknown page.");
      expect(moved).toEqual([]);
      await expect(readFile(join(root, missing, BODY_FILE), "utf8")).rejects.toThrow();
    });
  });

  test("rejects an index that is not a whole number", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      await expect(movePage(root, { id: page.id, parentId: null, index: -1 })).rejects.toThrow(
        "Unknown page.",
      );
      await expect(movePage(root, { id: page.id, parentId: null, index: 1.5 })).rejects.toThrow(
        "Unknown page.",
      );
    });
  });

  test("rejects placing a page inside itself", async () => {
    await withRoot(async (root) => {
      const parent = await createPage(root, null, earlier);
      const child = await createPage(root, parent.id, earlier);
      const before = await readFile(join(root, SIDEBAR_FILE), "utf8");
      await expect(
        movePage(root, { id: parent.id, parentId: parent.id, index: 0 }),
      ).rejects.toThrow("A page cannot be placed inside itself.");
      await expect(movePage(root, { id: parent.id, parentId: child.id, index: 0 })).rejects.toThrow(
        "A page cannot be placed inside itself.",
      );
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe(before);
    });
  });

  test("lists present nodes when the sidebar is missing, invalid, or repetitive", async () => {
    await withRoot(async (root) => {
      const first = idOf("a");
      const second = idOf("b");
      const third = idOf("c");
      await writeNode(root, second, "B");
      await writeNode(root, first, "A");
      await writeNode(root, third, "C");
      await mkdir(join(root, "not-an-id"));
      await writeFile(join(root, "not-an-id", BODY_FILE), "hidden", "utf8");
      await mkdir(join(root, idOf("d")));
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([first, second, third]);

      await writeFile(join(root, SIDEBAR_FILE), "{", "utf8");
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([first, second, third]);
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe("{");

      await writeFile(
        join(root, SIDEBAR_FILE),
        JSON.stringify({
          version: 1,
          items: [
            { id: third, children: [] },
            { id: first, children: [] },
            { id: third, children: [] },
            { id: "missing", children: [] },
          ],
        }),
        "utf8",
      );
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([third, first, second]);
    });
  });

  test("keeps an invalid sidebar when the next write replaces it", async () => {
    await withRoot(async (root) => {
      await writeFile(join(root, SIDEBAR_FILE), "{", "utf8");
      const page = await createPage(root, null, earlier);
      expect(await readFile(join(root, "sidebar.invalid.json"), "utf8")).toBe("{");
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe(
        formatSidebar([{ id: page.id, children: [] }]),
      );
    });
  });

  test("skips symbolic links", async () => {
    await withRoot(async (root) => {
      await withRoot(async (outside) => {
        const page = await createPage(outside, null, earlier);
        await symlink(join(outside, page.id), join(root, page.id));
        const linked = idOf("c");
        await mkdir(join(root, linked));
        await symlink(join(outside, page.id, BODY_FILE), join(root, linked, BODY_FILE));
        await writeFile(join(root, linked, META_FILE), formatMeta(newMeta(earlier)), "utf8");
        expect((await listTree(root)).tree).toEqual([]);
      });
    });
  });

  test("moves a page and the pages nested under it without rewriting their files", async () => {
    await withRoot(async (root) => {
      const parent = await createPage(root, null, earlier);
      const child = await createPage(root, parent.id, earlier);
      const sibling = await createPage(root, parent.id, earlier);
      const kept = await createPage(root, null, earlier);
      const parentMeta = await readFile(join(root, parent.id, META_FILE), "utf8");
      const parentBody = await readFile(join(root, parent.id, BODY_FILE), "utf8");
      const childMeta = await readFile(join(root, child.id, META_FILE), "utf8");
      const { sink, trash } = await park(root);
      await deletePage(root, parent.id, trash);
      expect(await readFile(join(sink, parent.id, META_FILE), "utf8")).toBe(parentMeta);
      expect(await readFile(join(sink, parent.id, BODY_FILE), "utf8")).toBe(parentBody);
      expect(await readFile(join(sink, child.id, META_FILE), "utf8")).toBe(childMeta);
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe(formatSidebar([{ id: kept.id, children: [] }]));
      expect((await listTree(root)).tree).toEqual([{ id: kept.id, title: "", children: [] }]);
      await expect(readdir(join(root, parent.id))).rejects.toThrow();
      expect((await readdir(sink)).sort()).toEqual([child.id, parent.id, sibling.id].sort());
    });
  });

  test("refuses a page that is not in the tree and moves nothing", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      const aside = idOf("b");
      await writeNode(root, aside, "Aside");
      await writeFile(
        join(root, "trash.json"),
        JSON.stringify({ version: 1, entries: [{ id: aside, parentId: null, index: 0 }] }, null, 2) + "\n",
        "utf8",
      );
      const sidebar = await readFile(join(root, SIDEBAR_FILE), "utf8");
      const moved: string[] = [];
      await expect(
        deletePage(root, aside, async (path) => {
          moved.push(path);
        }),
      ).rejects.toThrow("Unknown page.");
      expect(moved).toEqual([]);
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe(sidebar);
      expect(await readFile(join(root, aside, META_FILE), "utf8")).toContain("Aside");
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([page.id]);
    });
  });

  test("does not write the sidebar when the move fails", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      const sidebar = await readFile(join(root, SIDEBAR_FILE), "utf8");
      await expect(
        deletePage(root, page.id, async () => {
          throw new Error("The system trash refused the page.");
        }),
      ).rejects.toThrow("The system trash refused the page.");
      expect(await readFile(join(root, SIDEBAR_FILE), "utf8")).toBe(sidebar);
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([page.id]);
    });
  });

  test("keeps an id recorded in an old trash file out of the tree and does not write that file", async () => {
    await withRoot(async (root) => {
      const kept = await createPage(root, null, earlier);
      const held = idOf("b");
      await writeNode(root, held, "Held");
      const trash = JSON.stringify({ version: 1, entries: [{ id: held, parentId: null, index: 0 }] }, null, 2) + "\n";
      await writeFile(join(root, "trash.json"), trash, "utf8");
      expect((await listTree(root)).tree).toEqual([{ id: kept.id, title: "", children: [] }]);
      expect(await readFile(join(root, "trash.json"), "utf8")).toBe(trash);
      const created = await createPage(root, null, later);
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([kept.id, created.id]);
      expect(await readFile(join(root, "trash.json"), "utf8")).toBe(trash);
    });
  });

  test("releases an old trash file into the sink and leaves a page that is still in the sidebar", async () => {
    await withRoot(async (root) => {
      const kept = await createPage(root, null, earlier);
      const held = idOf("b");
      await writeNode(root, held, "Held");
      await writeFile(
        join(root, "trash.json"),
        JSON.stringify(
          {
            version: 1,
            entries: [
              { id: held, parentId: null, index: 0 },
              { id: kept.id, parentId: null, index: 1 },
            ],
          },
          null,
          2,
        ) + "\n",
        "utf8",
      );
      const { sink, trash } = await park(root);
      await releaseStoredTrash(root, trash);
      expect(await readdir(sink)).toEqual([held]);
      await expect(readFile(join(root, "trash.json"), "utf8")).rejects.toThrow();
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([kept.id]);
      expect(await readFile(join(sink, held, META_FILE), "utf8")).toContain("Held");
    });
  });

  test("removes a symbolic link named trash.json and does not follow it", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null, earlier);
      const outside = join(root, "outside-trash.json");
      const text = "leave this file\n";
      await writeFile(outside, text, "utf8");
      await symlink(outside, join(root, "trash.json"));
      const { trash } = await park(root);
      await releaseStoredTrash(root, trash);
      expect(await readFile(outside, "utf8")).toBe(text);
      await expect(lstat(join(root, "trash.json"))).rejects.toThrow();
      expect((await listTree(root)).tree.map((node) => node.id)).toEqual([page.id]);
    });
  });

  test("reads the committed fixture without writing", async () => {
    for (const id of [homeId, draftId, notesId]) {
      expect(id).toHaveLength(ENTITY_ID_LENGTH);
      expect(ENTITY_ID_PATTERN.test(id)).toBe(true);
    }
    const before = await relativeFiles(fixtureRoot);
    const sidebar = await readFile(join(fixtureRoot, SIDEBAR_FILE), "utf8");
    expect((await listTree(fixtureRoot)).tree).toEqual([
      {
        id: homeId,
        title: "Overview",
        children: [{ id: draftId, title: "Draft", children: [] }],
      },
      { id: notesId, title: "Notes", children: [] },
    ]);
    expect(await readBody(fixtureRoot, homeId)).toEqual({
      version: BODY_VERSION,
      doc: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "A short note." }] },
          { type: "paragraph" },
        ],
      },
    });
    expect(await relativeFiles(fixtureRoot)).toEqual(before);
    expect(await readFile(join(fixtureRoot, SIDEBAR_FILE), "utf8")).toBe(sidebar);
  });
});
