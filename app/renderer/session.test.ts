import { describe, expect, test } from "vitest";
import {
  activateTab,
  back,
  canBack,
  canForward,
  closeTab,
  currentEntry,
  currentPage,
  emptySession,
  forgetMissingNotebooks,
  forgetMissingPages,
  forgetPages,
  forward,
  openTrash,
  openTrashedPage,
  openWhere,
  renamePage,
  showPage,
  tabViews,
  trashTabId,
  type PageRef,
  type Session,
} from "./session.ts";

function page(id: string, title = id): PageRef {
  return { id, title };
}

function trashOf(notebookId = "nb"): PageRef {
  return page(`${notebookId}/trash`, "Trash");
}

describe("openWhere", () => {
  test("keeps the current tab unless the click is a command-click", () => {
    expect(openWhere({ metaKey: false })).toBe("current");
    expect(openWhere({ metaKey: true })).toBe("new-tab");
  });
});

describe("showPage", () => {
  test("opens the first page as a tab", () => {
    const session = showPage(emptySession, page("a", "A"), "current", "t1");
    expect(session.activeId).toBe("t1");
    expect(currentPage(session)).toEqual(page("a", "A"));
    expect(currentEntry(session)).toEqual(page("a", "A"));
    expect(tabViews(session)).toEqual([{ id: "t1", title: "A" }]);
    expect(canBack(session)).toBe(false);
    expect(canForward(session)).toBe(false);
  });

  test("shows the next page in the current tab", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "t2");
    expect(session.tabs).toHaveLength(1);
    expect(session.activeId).toBe("t1");
    expect(currentPage(session)).toEqual(page("b", "B"));
    expect(canBack(session)).toBe(true);
    expect(tabViews(session)).toEqual([{ id: "t1", title: "B" }]);
  });

  test("does not record a second visit of the page already shown", () => {
    const opened = showPage(emptySession, page("a", "A"), "current", "t1");
    expect(showPage(opened, page("a", "A"), "current", "t2")).toBe(opened);
  });

  test("updates the recorded title when the same page is opened under a new title", () => {
    const opened = showPage(emptySession, page("a", "A"), "current", "t1");
    const renamed = showPage(opened, page("a", "After"), "current", "t2");
    expect(renamed.tabs).toHaveLength(1);
    expect(currentPage(renamed)?.title).toBe("After");
    expect(canBack(renamed)).toBe(false);
  });

  test("walks back and forward inside the current tab", () => {
    let session = showPage(emptySession, page("a"), "current", "t1");
    session = showPage(session, page("b"), "current", "x");
    session = back(session);
    expect(currentPage(session)?.id).toBe("a");
    expect(canBack(session)).toBe(false);
    expect(canForward(session)).toBe(true);
    session = forward(session);
    expect(currentPage(session)?.id).toBe("b");
    expect(forward(session)).toBe(session);
  });

  test("drops the pages ahead when a page is opened after back", () => {
    let session = showPage(emptySession, page("a"), "current", "t1");
    session = showPage(session, page("b"), "current", "x");
    session = showPage(session, page("c"), "current", "y");
    session = back(session);
    session = back(session);
    session = showPage(session, page("d"), "current", "z");
    expect(currentPage(session)?.id).toBe("d");
    expect(canForward(session)).toBe(false);
    session = back(session);
    expect(currentPage(session)?.id).toBe("a");
    expect(forward(session) === session).toBe(false);
    expect(currentPage(forward(session))?.id).toBe("d");
  });

  test("opens a command-click in a new tab and leaves the other tab where it was", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = showPage(session, page("c", "C"), "new-tab", "t2");
    expect(session.tabs.map((tab) => tab.id)).toEqual(["t1", "t2"]);
    expect(session.activeId).toBe("t2");
    expect(currentPage(session)?.id).toBe("c");
    expect(canBack(session)).toBe(false);
    const first = session.tabs[0];
    expect(first?.index).toBe(1);
    expect(first?.entries.map((entry) => entry.id)).toEqual(["a", "b"]);
    session = activateTab(session, "t1");
    session = back(session);
    expect(currentPage(session)?.id).toBe("a");
    session = activateTab(session, "t2");
    expect(currentPage(session)?.id).toBe("c");
    expect(canBack(session)).toBe(false);
  });
});

describe("closeTab and renamePage", () => {
  test("closing the active tab selects the neighbour and keeps its history", () => {
    let session = showPage(emptySession, page("a"), "current", "t1");
    session = showPage(session, page("b"), "current", "x");
    session = showPage(session, page("c"), "new-tab", "t2");
    session = closeTab(session, "t2");
    expect(session.activeId).toBe("t1");
    expect(currentPage(session)?.id).toBe("b");
    expect(canBack(session)).toBe(true);
    expect(closeTab(session, "missing")).toBe(session);
  });

  test("renames every visit of the page, in every tab", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = showPage(session, page("a", "A"), "new-tab", "t2");
    session = renamePage(session, "a", "After");
    expect(session.tabs[0]?.entries[0]?.title).toBe("After");
    expect(session.tabs[1]?.entries[0]?.title).toBe("After");
    expect(tabViews(session).map((tab) => tab.title)).toEqual(["B", "After"]);
    expect(renamePage(session, "a", "After")).toBe(session);
  });
});

describe("forgetMissingNotebooks", () => {
  test("drops a notebook that the folder no longer has, and keeps the others", () => {
    const kept = "kept";
    const gone = "gone";
    const session: Session = {
      activeId: "tab-1",
      tabs: [
        {
          id: "tab-1",
          index: 2,
          entries: [
            { id: "home", title: "Home" },
            { id: `${gone}/page`, title: "Gone page" },
            { id: gone, title: "Gone notebook" },
            { id: `${kept}/page`, title: "Kept page" },
          ],
        },
        { id: "tab-2", index: 0, entries: [{ id: `${gone}/trash`, title: "Trash" }] },
        { id: "tab-3", index: 0, entries: [{ id: "settings", title: "Settings" }] },
      ],
    };
    const next = forgetMissingNotebooks(session, new Set([kept]));
    expect(next.tabs.map((tab) => tab.id)).toEqual(["tab-1", "tab-3"]);
    expect(next.tabs[0]?.entries.map((entry) => entry.id)).toEqual(["home", `${kept}/page`]);
    expect(next.tabs[0]?.index).toBe(0);
    expect(next.tabs[1]?.entries.map((entry) => entry.id)).toEqual(["settings"]);
    expect(next.activeId).toBe("tab-1");
  });
});

describe("forgetMissingPages", () => {
  test("drops a page the listing lacks, and keeps the notebook, the trash, and another notebook", () => {
    const notebook = "nb";
    const other = "other";
    const session: Session = {
      activeId: "tab-1",
      tabs: [
        {
          id: "tab-1",
          index: 1,
          entries: [
            { id: `${notebook}/keep`, title: "Keep" },
            { id: `${notebook}/gone`, title: "Gone" },
            { id: `${notebook}/later`, title: "Later" },
            { id: notebook, title: "Notebook" },
            { id: `${notebook}/trash`, title: "Trash" },
            { id: `${other}/gone`, title: "Other" },
          ],
        },
      ],
    };
    const next = forgetMissingPages(session, notebook, new Set(["keep", "later"]));
    expect(next.tabs[0]?.entries.map((entry) => entry.id)).toEqual([
      `${notebook}/keep`,
      `${notebook}/later`,
      notebook,
      `${notebook}/trash`,
      `${other}/gone`,
    ]);
    expect(currentPage(next)?.id).toBe(`${notebook}/keep`);
    expect(canForward(next)).toBe(true);
    expect(forward(next).tabs[0]?.entries[1]?.id).toBe(`${notebook}/later`);
  });
});

describe("forgetPages", () => {
  test("drops a deleted page and closes a tab that only showed it", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = showPage(session, page("c", "C"), "new-tab", "t2");
    session = forgetPages(session, new Set(["c"]));
    expect(session.tabs).toHaveLength(1);
    expect(session.activeId).toBe("t1");
    expect(currentPage(session)?.id).toBe("b");
  });

  test("shows the page before the one that was deleted", () => {
    let session = showPage(emptySession, page("a"), "current", "t1");
    session = showPage(session, page("b"), "current", "x");
    session = showPage(session, page("c"), "current", "x");
    session = back(session);
    session = forgetPages(session, new Set(["b"]));
    expect(currentPage(session)?.id).toBe("a");
    expect(canForward(session)).toBe(true);
    expect(session.tabs[0]?.entries.map((entry) => entry.id)).toEqual(["a", "c"]);
  });

  test("leaves the trash tab open, because that tab has no visits", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "new-tab", "t2");
    session = openTrash(session, trashOf());
    session = forgetPages(session, new Set(["a", "b"]));
    expect(session.tabs).toEqual([{ id: trashTabId, entries: [trashOf()], index: 0 }]);
    expect(session.activeId).toBe(trashTabId);
    expect(currentPage(session)).toBeNull();
  });

  test("keeps the trash tab when the active page tab is closed by a forgotten page", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = openTrash(session, trashOf());
    session = activateTab(session, "t1");
    session = forgetPages(session, new Set(["a"]));
    expect(session.tabs.map((tab) => tab.id)).toEqual([trashTabId]);
    expect(session.activeId).toBe(trashTabId);
  });
});

describe("trash tab", () => {
  test("opens one tab titled Trash, with no page and no history", () => {
    const session = openTrash(emptySession, trashOf());
    expect(trashTabId).toBe("trash");
    expect(session.activeId).toBe(trashTabId);
    expect(session.tabs).toEqual([{ id: trashTabId, entries: [trashOf()], index: 0 }]);
    expect(currentPage(session)).toBeNull();
    expect(currentEntry(session)).toEqual(trashOf());
    expect(tabViews(session)).toEqual([{ id: trashTabId, title: "Trash" }]);
    expect(canBack(session)).toBe(false);
    expect(canForward(session)).toBe(false);
    expect(back(session)).toBe(session);
    expect(forward(session)).toBe(session);
    expect(openTrash(session, trashOf())).toBe(session);
  });

  test("activates the trash tab already in the row and does not open a second one", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = openTrash(session, trashOf());
    session = showPage(session, page("b", "B"), "current", "t2");
    session = activateTab(session, "t2");
    const again = openTrash(session, trashOf());
    expect(again.tabs.map((tab) => tab.id)).toEqual(["t1", trashTabId, "t2"]);
    expect(again.tabs.filter((tab) => tab.id === trashTabId)).toHaveLength(1);
    expect(again.activeId).toBe(trashTabId);
    expect(again.tabs[1]?.entries).toEqual([trashOf()]);
    expect(openTrash(again, trashOf())).toBe(again);
  });

  test("back and forward leave the session unchanged while the trash tab is active", () => {
    let session = showPage(emptySession, page("a"), "current", "t1");
    session = showPage(session, page("b"), "current", "x");
    session = showPage(session, page("c"), "current", "y");
    session = back(session);
    session = openTrash(session, trashOf());
    expect(canBack(session)).toBe(false);
    expect(canForward(session)).toBe(false);
    expect(back(session)).toBe(session);
    expect(forward(session)).toBe(session);
    expect(session.tabs[0]?.index).toBe(1);
    expect(session.tabs[0]?.entries.map((entry) => entry.id)).toEqual(["a", "b", "c"]);
    expect(session.tabs[1]?.entries).toEqual([trashOf()]);
  });

  test("opens a page tab when the trash tab is showing, and records no visit on it", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = openTrash(session, trashOf());
    session = showPage(session, page("b", "B"), "current", "t2");
    expect(session.tabs.map((tab) => tab.id)).toEqual(["t1", trashTabId, "t2"]);
    expect(session.activeId).toBe("t2");
    expect(currentPage(session)).toEqual(page("b", "B"));
    expect(session.tabs[1]?.entries).toEqual([trashOf()]);
    expect(session.tabs[0]?.entries.map((entry) => entry.id)).toEqual(["a"]);
  });

  test("activates the first page tab already showing the listed page", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("a", "A"), "new-tab", "t2");
    session = openTrash(session, trashOf());
    const opened = openTrashedPage(session, page("a", "A"), "t3");
    expect(opened.activeId).toBe("t1");
    expect(opened.tabs.map((tab) => tab.id)).toEqual(["t1", "t2", trashTabId]);
    expect(opened.tabs[2]?.entries).toEqual([trashOf()]);
    expect(currentPage(opened)?.id).toBe("a");
  });

  test("does not treat an earlier visit as the page the tab shows", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = showPage(session, page("a", "A"), "new-tab", "t2");
    session = openTrash(session, trashOf());
    const opened = openTrashedPage(session, page("a", "A"), "t3");
    expect(opened.activeId).toBe("t2");
    expect(opened.tabs.map((tab) => tab.id)).toEqual(["t1", "t2", trashTabId]);
    expect(opened.tabs[0]?.index).toBe(1);
  });

  test("appends a page tab when no open tab shows the listed page", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = openTrash(session, trashOf());
    session = openTrashedPage(session, page("a", "After"), "t2");
    expect(session.activeId).toBe("t2");
    expect(session.tabs.map((tab) => tab.id)).toEqual(["t1", trashTabId, "t2"]);
    expect(currentPage(session)).toEqual(page("a", "After"));
    expect(session.tabs[1]?.entries).toEqual([trashOf()]);
    expect(session.tabs[0]?.index).toBe(1);
    expect(session.tabs[0]?.entries.map((entry) => entry.title)).toEqual(["After", "B"]);
  });

  test("keeps the session when the listed page is already the one shown", () => {
    const session = showPage(emptySession, page("a", "A"), "current", "t1");
    expect(openTrashedPage(session, page("a", "A"), "t2")).toBe(session);
  });

  test("closing the trash tab leaves the page tab and its history", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = openTrash(session, trashOf());
    session = closeTab(session, trashTabId);
    expect(session.tabs.map((tab) => tab.id)).toEqual(["t1"]);
    expect(session.activeId).toBe("t1");
    expect(currentPage(session)?.id).toBe("b");
    expect(canBack(session)).toBe(true);
  });

  test("replaces the trash tab's entry when another notebook's trash is opened", () => {
    const first = trashOf("alpha");
    const second = trashOf("beta");
    let session = openTrash(emptySession, first);
    expect(currentEntry(session)).toEqual(first);
    expect(currentPage(session)).toBeNull();
    session = showPage(session, page("a", "A"), "current", "t1");
    session = openTrash(session, second);
    const trash = session.tabs.find((tab) => tab.id === trashTabId);
    expect(session.tabs.filter((tab) => tab.id === trashTabId)).toHaveLength(1);
    expect(session.activeId).toBe(trashTabId);
    expect(trash?.entries).toEqual([second]);
    expect(trash?.index).toBe(0);
    expect(currentEntry(session)).toEqual(second);
    expect(currentPage(session)).toBeNull();
    expect(canBack(session)).toBe(false);
    expect(canForward(session)).toBe(false);
    expect(back(session)).toBe(session);
    expect(session.tabs.find((tab) => tab.id === "t1")?.entries).toEqual([page("a", "A")]);
    expect(openTrash(session, second)).toBe(session);
  });
});
