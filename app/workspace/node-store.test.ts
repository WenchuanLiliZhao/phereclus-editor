import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { ENTITY_ID_LENGTH, ENTITY_ID_PATTERN } from "../../src/mentions.ts";
import {
  BODY_FILE,
  NEW_PAGE_MARKDOWN,
  ORDER_FILE,
  UNTITLED_TITLE,
} from "../contract.ts";
import { createPage, listTree, movePage, readBody, writeBody } from "./node-store.ts";

const homeId = "Wk3mN8pQ_1aBcDeFgHiJx";
const draftId = "draftPage0yyyyyyyyyyy";
const notesId = "n0tesPage0xxxxxxxxxxx";
const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), "../../test-workspace");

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

async function writePage(dir: string, id: string, markdown: string): Promise<void> {
  const pageDir = join(dir, id);
  await mkdir(pageDir);
  await writeFile(join(pageDir, BODY_FILE), markdown, "utf8");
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
  test("creates a page and lists it", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null);
      expect(page.title).toBe(UNTITLED_TITLE);
      expect(ENTITY_ID_PATTERN.test(page.id)).toBe(true);
      expect(await listTree(root)).toEqual([
        { id: page.id, title: UNTITLED_TITLE, children: [] },
      ]);
      expect(await readFile(join(root, page.id, BODY_FILE), "utf8")).toBe(NEW_PAGE_MARKDOWN);
      expect(await readFile(join(root, ORDER_FILE), "utf8")).toBe(
        JSON.stringify({ children: [page.id] }, null, 2) + "\n",
      );
    });
  });

  test("appends a created page after recorded siblings", async () => {
    await withRoot(async (root) => {
      const early = idOf("m");
      const middle = idOf("a");
      await writePage(root, early, "# Early\n");
      await writePage(root, middle, "# Middle\n");
      await writeFile(
        join(root, ORDER_FILE),
        JSON.stringify({ children: [early, middle] }, null, 2) + "\n",
        "utf8",
      );
      const created = await createPage(root, null);
      expect((await listTree(root)).map((node) => node.id)).toEqual([
        early,
        middle,
        created.id,
      ]);

      const late = idOf("z");
      await writePage(root, late, "# Late\n");
      const appended = await createPage(root, null);
      const ids = (await listTree(root)).map((node) => node.id);
      expect(ids[ids.length - 1]).toBe(appended.id);
      expect(ids).toContain(late);
      expect(ids.indexOf(late)).toBeLessThan(ids.indexOf(appended.id));
    });
  });

  test("creates a nested page", async () => {
    await withRoot(async (root) => {
      const parent = await createPage(root, null);
      const child = await createPage(root, parent.id);
      expect(child.title).toBe(UNTITLED_TITLE);
      expect(await listTree(root)).toEqual([
        {
          id: parent.id,
          title: UNTITLED_TITLE,
          children: [{ id: child.id, title: UNTITLED_TITLE, children: [] }],
        },
      ]);
      expect(await readFile(join(root, parent.id, ORDER_FILE), "utf8")).toBe(
        JSON.stringify({ children: [child.id] }, null, 2) + "\n",
      );
    });
  });

  test("reads and writes a page body", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null);
      expect(await readBody(root, page.id)).toBe(NEW_PAGE_MARKDOWN);
      const markdown = "# Renamed\n\nHello.\n";
      await writeBody(root, page.id, markdown);
      expect(await readBody(root, page.id)).toBe(markdown);
      expect(await listTree(root)).toEqual([{ id: page.id, title: "Renamed", children: [] }]);
    });
  });

  test("reorders siblings", async () => {
    await withRoot(async (root) => {
      const first = await createPage(root, null);
      const second = await createPage(root, null);
      const third = await createPage(root, null);
      expect((await listTree(root)).map((node) => node.id)).toEqual([
        first.id,
        second.id,
        third.id,
      ]);
      await movePage(root, { id: third.id, parentId: null, index: 0 });
      expect((await listTree(root)).map((node) => node.id)).toEqual([
        third.id,
        first.id,
        second.id,
      ]);
    });
  });

  test("appends a page when the index is past the end", async () => {
    await withRoot(async (root) => {
      const first = await createPage(root, null);
      const second = await createPage(root, null);
      await movePage(root, { id: first.id, parentId: null, index: 9 });
      expect((await listTree(root)).map((node) => node.id)).toEqual([second.id, first.id]);
    });
  });

  test("moves a nested page onto the root", async () => {
    await withRoot(async (root) => {
      const home = await createPage(root, null);
      const notes = await createPage(root, null);
      const draft = await createPage(root, home.id);
      await movePage(root, { id: draft.id, parentId: null, index: 1 });
      expect(await listTree(root)).toEqual([
        { id: home.id, title: UNTITLED_TITLE, children: [] },
        { id: draft.id, title: UNTITLED_TITLE, children: [] },
        { id: notes.id, title: UNTITLED_TITLE, children: [] },
      ]);
      expect(await readFile(join(root, ORDER_FILE), "utf8")).toBe(
        JSON.stringify({ children: [home.id, draft.id, notes.id] }, null, 2) + "\n",
      );
      expect(await readFile(join(root, home.id, ORDER_FILE), "utf8")).toBe(
        JSON.stringify({ children: [] }, null, 2) + "\n",
      );
    });
  });

  test("moves a page under another page and keeps its children", async () => {
    await withRoot(async (root) => {
      const home = await createPage(root, null);
      const notes = await createPage(root, null);
      const draft = await createPage(root, home.id);
      await movePage(root, { id: home.id, parentId: notes.id, index: 0 });
      expect(await listTree(root)).toEqual([
        {
          id: notes.id,
          title: UNTITLED_TITLE,
          children: [
            {
              id: home.id,
              title: UNTITLED_TITLE,
              children: [{ id: draft.id, title: UNTITLED_TITLE, children: [] }],
            },
          ],
        },
      ]);
    });
  });

  test("rejects an unknown page and does not create one", async () => {
    await withRoot(async (root) => {
      const missing = idOf("z");
      await expect(readBody(root, "..")).rejects.toThrow("Unknown page.");
      await expect(writeBody(root, "..", "x")).rejects.toThrow("Unknown page.");
      await expect(createPage(root, "..")).rejects.toThrow("Unknown page.");
      await expect(readBody(root, missing)).rejects.toThrow("Unknown page.");
      await expect(writeBody(root, missing, "x")).rejects.toThrow("Unknown page.");
      await expect(createPage(root, missing)).rejects.toThrow("Unknown page.");
      await expect(
        movePage(root, { id: missing, parentId: null, index: 0 }),
      ).rejects.toThrow("Unknown page.");
      await expect(
        movePage(root, { id: missing, parentId: missing, index: 0 }),
      ).rejects.toThrow("Unknown page.");
      await expect(readFile(join(root, missing, BODY_FILE), "utf8")).rejects.toThrow();
    });
  });

  test("rejects an index that is not a whole number", async () => {
    await withRoot(async (root) => {
      const page = await createPage(root, null);
      await expect(
        movePage(root, { id: page.id, parentId: null, index: -1 }),
      ).rejects.toThrow("Unknown page.");
      await expect(
        movePage(root, { id: page.id, parentId: null, index: 1.5 }),
      ).rejects.toThrow("Unknown page.");
    });
  });

  test("rejects placing a page inside itself", async () => {
    await withRoot(async (root) => {
      const parent = await createPage(root, null);
      const child = await createPage(root, parent.id);
      const before = await listTree(root);
      await expect(
        movePage(root, { id: parent.id, parentId: parent.id, index: 0 }),
      ).rejects.toThrow("A page cannot be placed inside itself.");
      await expect(
        movePage(root, { id: parent.id, parentId: child.id, index: 0 }),
      ).rejects.toThrow("A page cannot be placed inside itself.");
      expect(await listTree(root)).toEqual(before);
    });
  });

  test("orders present pages when order.json is missing or invalid", async () => {
    await withRoot(async (root) => {
      const first = idOf("a");
      const second = idOf("b");
      const third = idOf("c");
      await writePage(root, second, "# B\n");
      await writePage(root, first, "# A\n");
      await writePage(root, third, "# C\n");
      await mkdir(join(root, "not-an-id"));
      await writeFile(join(root, "not-an-id", BODY_FILE), "# Hidden\n", "utf8");
      await mkdir(join(root, idOf("d")));
      const hidden = idOf("e");
      await writePage(join(root, "not-an-id"), hidden, "# Nested\n");
      expect((await listTree(root)).map((node) => node.id)).toEqual([first, second, third]);
      await writeFile(join(root, ORDER_FILE), "{", "utf8");
      expect((await listTree(root)).map((node) => node.id)).toEqual([first, second, third]);
      await writeFile(
        join(root, ORDER_FILE),
        JSON.stringify({ children: [third, first, third, "missing"] }),
        "utf8",
      );
      expect((await listTree(root)).map((node) => node.id)).toEqual([third, first, second]);
    });
  });

  test("skips symbolic links", async () => {
    await withRoot(async (root) => {
      await withRoot(async (outside) => {
        const page = await createPage(outside, null);
        await symlink(join(outside, page.id), join(root, page.id));
        const linked = idOf("c");
        await mkdir(join(root, linked));
        await symlink(join(outside, page.id, BODY_FILE), join(root, linked, BODY_FILE));
        expect(await listTree(root)).toEqual([]);
      });
    });
  });

  test("reads the committed fixture without writing", async () => {
    for (const id of [homeId, draftId, notesId]) {
      expect(id).toHaveLength(ENTITY_ID_LENGTH);
      expect(ENTITY_ID_PATTERN.test(id)).toBe(true);
    }
    expect(await relativeFiles(fixtureRoot)).toEqual([
      `${homeId}/body.md`,
      `${homeId}/${draftId}/body.md`,
      `${homeId}/order.json`,
      `${notesId}/body.md`,
      "order.json",
    ]);
    const orderPath = join(fixtureRoot, ORDER_FILE);
    const before = await readFile(orderPath, "utf8");
    expect(before).toBe(JSON.stringify({ children: [homeId, notesId] }, null, 2) + "\n");
    expect(await readFile(join(fixtureRoot, homeId, ORDER_FILE), "utf8")).toBe(
      JSON.stringify({ children: [draftId] }, null, 2) + "\n",
    );
    expect(await readFile(join(fixtureRoot, homeId, BODY_FILE), "utf8")).toBe(
      "# Home\n\nA short note.\n",
    );
    expect(await readFile(join(fixtureRoot, homeId, draftId, BODY_FILE), "utf8")).toBe(
      "# Draft\n\nA nested page.\n",
    );
    expect(await readFile(join(fixtureRoot, notesId, BODY_FILE), "utf8")).toBe(
      "# Notes\n\nAnother page.\n",
    );
    expect(await listTree(fixtureRoot)).toEqual([
      {
        id: homeId,
        title: "Home",
        children: [{ id: draftId, title: "Draft", children: [] }],
      },
      { id: notesId, title: "Notes", children: [] },
    ]);
    expect(await readFile(orderPath, "utf8")).toBe(before);
  });
});
