import { describe, expect, test } from "vitest";
import { pageAddress } from "./address.ts";
import { emptySession, type Session } from "./session.ts";
import { readWindowSession, tabCounter, WINDOW_SESSION_KEY, writeWindowSession } from "./window-session.ts";

const notebookId = "fieldN0tebook0aaaaaaa";
const pageId = "Wk3mN8pQ_1aBcDeFgHiJx";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    key(index: number) {
      return [...values.keys()][index] ?? null;
    },
    removeItem(key: string) {
      values.delete(key);
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

function stored(session: Session): Session {
  const storage = memoryStorage();
  writeWindowSession(storage, session);
  return readWindowSession(storage);
}

describe("readWindowSession", () => {
  test("keeps both tabs, and the place each tab can move from", () => {
    const session: Session = {
      activeId: "tab-2",
      tabs: [
        {
          id: "tab-1",
          index: 1,
          entries: [
            { id: "home", title: "Home" },
            { id: notebookId, title: "Field notes" },
            { id: pageAddress(notebookId, pageId), title: "Overview" },
          ],
        },
        {
          id: "tab-2",
          index: 0,
          entries: [{ id: "settings", title: "Settings" }],
        },
      ],
    };
    expect(stored(session)).toEqual(session);
  });

  test("drops a stored trash tab and keeps the page tab", () => {
    const session: Session = {
      activeId: "tab-1",
      tabs: [
        { id: "tab-1", index: 0, entries: [{ id: pageAddress(notebookId, pageId), title: "Overview" }] },
        { id: "trash", index: 0, entries: [{ id: `${notebookId}/trash`, title: "Trash" }] },
      ],
    };
    const storage = memoryStorage();
    writeWindowSession(storage, session);
    const read = readWindowSession(storage);
    expect(read.tabs.map((tab) => tab.id)).toEqual(["tab-1"]);
    expect(read.activeId).toBe("tab-1");

    writeWindowSession(storage, { ...session, activeId: "trash" });
    expect(readWindowSession(storage).activeId).toBe("tab-1");
  });

  test("a session that is only the old trash tab is empty", () => {
    const storage = memoryStorage();
    writeWindowSession(storage, {
      activeId: "trash",
      tabs: [{ id: "trash", index: 0, entries: [{ id: `${notebookId}/trash`, title: "Trash" }] }],
    });
    expect(readWindowSession(storage)).toEqual(emptySession);
  });

  test("a missing key, malformed JSON, and another version are an empty session", () => {
    const storage = memoryStorage();
    expect(readWindowSession(storage)).toEqual(emptySession);
    storage.setItem(WINDOW_SESSION_KEY, "{");
    expect(readWindowSession(storage)).toEqual(emptySession);
    writeWindowSession(storage, emptySession);
    const parsed = JSON.parse(storage.getItem(WINDOW_SESSION_KEY) ?? "{}") as { version: number };
    parsed.version = 2;
    storage.setItem(WINDOW_SESSION_KEY, JSON.stringify(parsed));
    expect(readWindowSession(storage)).toEqual(emptySession);
  });

  test("an address, a tab, or an index that fails a check is an empty session", () => {
    const good: Session = {
      activeId: "tab-1",
      tabs: [{ id: "tab-1", index: 0, entries: [{ id: pageAddress(notebookId, pageId), title: "Overview" }] }],
    };
    const storage = memoryStorage();
    const rejects = [
      { ...good, tabs: [{ ...good.tabs[0], entries: [{ id: `${notebookId}//`, title: "No" }] }] },
      { ...good, tabs: [{ ...good.tabs[0], entries: [{ id: `${notebookId}/extra/segment`, title: "No" }] }] },
      { ...good, tabs: [{ ...good.tabs[0], index: 4 }] },
      { ...good, tabs: [good.tabs[0], { ...good.tabs[0] }] },
      { ...good, activeId: "tab-9" },
      {
        activeId: "tab-1",
        tabs: [{ id: "not-a-tab", index: 0, entries: [{ id: pageAddress(notebookId, pageId), title: "Overview" }] }],
      },
    ];
    for (const session of rejects) {
      storage.setItem(WINDOW_SESSION_KEY, JSON.stringify({ version: 1, ...session }));
      expect(readWindowSession(storage)).toEqual(emptySession);
    }
  });

  test("the next tab id starts after the highest restored tab", () => {
    const session: Session = {
      activeId: "tab-4",
      tabs: [
        { id: "tab-2", index: 0, entries: [{ id: "home", title: "Home" }] },
        { id: "tab-4", index: 0, entries: [{ id: "settings", title: "Settings" }] },
      ],
    };
    expect(tabCounter(session)).toBe(4);
    expect(tabCounter(emptySession)).toBe(0);
    expect(
      tabCounter({
        activeId: "trash",
        tabs: [{ id: "trash", index: 0, entries: [{ id: `${notebookId}/trash`, title: "Trash" }] }],
      }),
    ).toBe(0);
  });

  test("writing an empty session replaces the previous value", () => {
    const storage = memoryStorage();
    writeWindowSession(storage, {
      activeId: "tab-1",
      tabs: [{ id: "tab-1", index: 0, entries: [{ id: "home", title: "Home" }] }],
    });
    writeWindowSession(storage, emptySession);
    expect(readWindowSession(storage)).toEqual(emptySession);
    expect(storage.getItem(WINDOW_SESSION_KEY)).not.toContain("tab-1");
  });
});
