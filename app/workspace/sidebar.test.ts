import { describe, expect, test } from "vitest";
import { SIDEBAR_VERSION, TRASH_VERSION } from "../contract.ts";
import {
  contains,
  formatSidebar,
  formatTrash,
  insertNode,
  parseSidebar,
  parseTrash,
  reconcile,
  removeNode,
} from "./sidebar.ts";

describe("sidebar", () => {
  test("sorts present ids in code-unit order when nothing was recorded", () => {
    expect(reconcile([], ["a", "B"]).map((item) => item.id)).toEqual(["B", "a"]);
  });

  test("keeps the first recorded place and appends ids that were not recorded", () => {
    const items = reconcile(
      [
        { id: "c", children: [{ id: "a", children: [] }] },
        { id: "a", children: [{ id: "d", children: [] }] },
        { id: "gone", children: [] },
      ],
      ["b", "c", "a", "d"],
    );
    expect(items).toEqual([
      { id: "c", children: [{ id: "a", children: [] }] },
      { id: "b", children: [] },
      { id: "d", children: [] },
    ]);
  });

  test("moves a node with the nodes it holds", () => {
    const start = [
      { id: "home", children: [{ id: "draft", children: [] }] },
      { id: "notes", children: [] },
    ];
    const lifted = removeNode(start, "home");
    expect(lifted.removed).toEqual({
      id: "home",
      children: [{ id: "draft", children: [] }],
    });
    expect(insertNode(lifted.items, "notes", 0, lifted.removed!)).toEqual([
      {
        id: "notes",
        children: [{ id: "home", children: [{ id: "draft", children: [] }] }],
      },
    ]);
  });

  test("appends when the index is past the end", () => {
    const items = [{ id: "a", children: [] }];
    expect(insertNode(items, null, 9, { id: "b", children: [] })).toEqual([
      { id: "a", children: [] },
      { id: "b", children: [] },
    ]);
  });

  test("knows when a node holds another", () => {
    const items = [{ id: "home", children: [{ id: "draft", children: [] }] }];
    expect(contains(items, "home", "home")).toBe(true);
    expect(contains(items, "home", "draft")).toBe(true);
    expect(contains(items, "draft", "home")).toBe(false);
  });

  test("reads the text it writes and rejects other text", () => {
    const items = [{ id: "home", children: [] }];
    expect(parseSidebar(formatSidebar(items))).toEqual({ version: SIDEBAR_VERSION, items });
    expect(parseSidebar("{")).toBeNull();
    expect(parseSidebar(JSON.stringify({ version: 2, items: [] }))).toBeNull();
    expect(parseSidebar(JSON.stringify({ version: SIDEBAR_VERSION, items: [{ id: 1 }] }))).toBeNull();
  });

  test("does not append an id that is only aside", () => {
    expect(reconcile([], ["a", "b"], ["b"])).toEqual([{ id: "a", children: [] }]);
  });

  test("keeps an id that is in the sidebar and in aside, and does not repeat it", () => {
    expect(
      reconcile([{ id: "a", children: [{ id: "b", children: [] }] }], ["a", "b", "c"], ["b"]),
    ).toEqual([
      { id: "a", children: [{ id: "b", children: [] }] },
      { id: "c", children: [] },
    ]);
  });

  test("reads the trash text it writes and rejects other text", () => {
    const entries = [
      { id: "home", parentId: null, index: 0 },
      { id: "draft", parentId: "home", index: 1 },
    ];
    expect(parseTrash(formatTrash(entries))).toEqual({ version: TRASH_VERSION, entries });
    expect(formatTrash(entries)).toBe(
      JSON.stringify({ version: TRASH_VERSION, entries }, null, 2) + "\n",
    );
    expect(parseTrash("{")).toBeNull();
    expect(parseTrash(JSON.stringify({ version: 2, entries: [] }))).toBeNull();
    expect(
      parseTrash(JSON.stringify({ version: TRASH_VERSION, entries: [{ id: "a", parentId: 1, index: 0 }] })),
    ).toBeNull();
    expect(
      parseTrash(
        JSON.stringify({ version: TRASH_VERSION, entries: [{ id: "a", parentId: null, index: -1 }] }),
      ),
    ).toBeNull();
    expect(
      parseTrash(
        JSON.stringify({ version: TRASH_VERSION, entries: [{ id: "a", parentId: null, index: 1.5 }] }),
      ),
    ).toBeNull();
    expect(parseTrash(JSON.stringify({ version: TRASH_VERSION, entries: [{ id: 1, parentId: null, index: 0 }] }))).toBeNull();
  });
});
