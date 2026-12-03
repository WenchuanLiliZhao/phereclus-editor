/**
 * The page last read, and the rows closed in a notebook.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { readReading, rememberCollapsed, rememberPage, rememberTabs } from "./reading.ts";

const notebookId = "fieldN0tebook0aaaaaaa";
const pageId = "draftPage0yyyyyyyyyyy";
const parentId = "Wk3mN8pQ_1aBcDeFgHiJx";
const otherNotebook = "sketchB00k0bbbbbbbbbb";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-reading-"));
  made.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("reading place", () => {
  test("a missing file is an empty place, and a damaged file is the same", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId: null,
      pageId: null,
      collapsed: {},
      tabs: null,
      active: 0,
    });
    await writeFile(join(data, "reading.json"), "{", "utf8");
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId: null,
      pageId: null,
      collapsed: {},
      tabs: null,
      active: 0,
    });
  });

  test("a held launch does not read or write", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await writeFile(join(data, "reading.json"), `${JSON.stringify({ [workspace]: { notebookId, pageId, collapsed: {} } })}\n`, "utf8");
    const before = await readFile(join(data, "reading.json"), "utf8");
    expect(await readReading(data, workspace, true)).toBeNull();
    await rememberPage(data, workspace, notebookId, pageId, true);
    await rememberCollapsed(data, workspace, notebookId, [parentId], true);
    await rememberTabs(data, workspace, [{ kind: "home" }], 0, true);
    expect(await readFile(join(data, "reading.json"), "utf8")).toBe(before);
  });

  test("the page is kept apart from the closed rows, and an id outside the grammar is left out", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await rememberCollapsed(data, workspace, notebookId, [parentId, "short", parentId], false);
    await rememberPage(data, workspace, notebookId, pageId, false);
    await rememberPage(data, workspace, "not-an-id", pageId, false);
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId,
      collapsed: { [notebookId]: [parentId] },
      tabs: null,
      active: 0,
    });
    await rememberCollapsed(data, workspace, "not-an-id", [parentId], false);
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId,
      collapsed: { [notebookId]: [parentId] },
      tabs: null,
      active: 0,
    });
  });

  test("a stored id outside the grammar is dropped, and a notebook without a page is kept", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await writeFile(
      join(data, "reading.json"),
      `${JSON.stringify({
        [workspace]: {
          notebookId,
          pageId: "short",
          collapsed: { [notebookId]: [parentId, "short"], short: [pageId] },
        },
      })}\n`,
      "utf8",
    );
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId: null,
      collapsed: { [notebookId]: [parentId] },
      tabs: null,
      active: 0,
    });
  });

  test("a path that is no longer a directory is dropped, and another workspace is left", async () => {
    const data = await scratch();
    const gone = join(await scratch(), "gone");
    const kept = join(await scratch(), "kept");
    await mkdir(gone);
    await mkdir(kept);
    await rememberPage(data, gone, notebookId, pageId, false);
    await rememberCollapsed(data, kept, otherNotebook, [], false);
    await rm(gone, { recursive: true });
    await rememberPage(data, kept, otherNotebook, pageId, false);
    const parsed: unknown = JSON.parse(await readFile(join(data, "reading.json"), "utf8"));
    expect(parsed).toEqual({
      [kept]: { notebookId: otherNotebook, pageId, collapsed: { [otherNotebook]: [] } },
    });
  });

  test("the tabs keep their order, and the page in front is the page last read", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await rememberCollapsed(data, workspace, notebookId, [parentId], false);
    await rememberTabs(
      data,
      workspace,
      [
        { kind: "home" },
        { kind: "page", notebookId, pageId },
        { kind: "page", notebookId: "short", pageId },
        { kind: "notebook", notebookId: otherNotebook },
      ],
      1,
      false,
    );
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId,
      collapsed: { [notebookId]: [parentId] },
      tabs: [
        { kind: "home" },
        { kind: "page", notebookId, pageId },
        { kind: "notebook", notebookId: otherNotebook },
      ],
      active: 1,
    });
    await rememberTabs(data, workspace, [{ kind: "settings" }, { kind: "home" }], 0, false);
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId,
      collapsed: { [notebookId]: [parentId] },
      tabs: [{ kind: "settings" }, { kind: "home" }],
      active: 0,
    });
    await rememberPage(data, workspace, otherNotebook, pageId, false);
    expect((await readReading(data, workspace, false))?.tabs).toEqual([{ kind: "settings" }, { kind: "home" }]);
  });

  test("a row that was closed stays closed, and a record without tabs still names the page", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await writeFile(
      join(data, "reading.json"),
      `${JSON.stringify({ [workspace]: { notebookId, pageId, collapsed: {}, tabs: [], active: 4 } })}\n`,
      "utf8",
    );
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId,
      collapsed: {},
      tabs: [],
      active: 0,
    });
    await writeFile(
      join(data, "reading.json"),
      `${JSON.stringify({
        [workspace]: {
          notebookId,
          pageId,
          collapsed: {},
          tabs: [{ kind: "away" }, { kind: "page", notebookId: "short", pageId }],
        },
      })}\n`,
      "utf8",
    );
    expect(await readReading(data, workspace, false)).toEqual({
      notebookId,
      pageId,
      collapsed: {},
      tabs: null,
      active: 0,
    });
  });

  test("writing the reading leaves shell.json as it was", async () => {
    const data = await scratch();
    const workspace = join(await scratch(), "notes");
    await mkdir(workspace);
    await writeFile(join(data, "shell.json"), "{\"recent\":[]}\n", "utf8");
    await rememberPage(data, workspace, notebookId, pageId, false);
    expect(await readFile(join(data, "shell.json"), "utf8")).toBe("{\"recent\":[]}\n");
  });
});
