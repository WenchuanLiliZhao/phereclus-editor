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
  openWhere,
  renamePage,
  reorderTabs,
  showPage,
  tabViews,
  type PageRef,
  type Session,
} from "./session.ts";

function page(id: string, title = id): PageRef {
  return { id, title };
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

describe("reorderTabs", () => {
  test("moves a tab and keeps the pages it shows", () => {
    let session = showPage(emptySession, page("a", "A"), "current", "t1");
    session = showPage(session, page("b", "B"), "current", "x");
    session = showPage(session, page("c", "C"), "new-tab", "t2");
    session = showPage(session, page("d", "D"), "new-tab", "t3");
    session = activateTab(session, "t1");
    const moved = reorderTabs(session, "t1", 2);
    expect(moved.tabs.map((tab) => tab.id)).toEqual(["t2", "t3", "t1"]);
    expect(moved.activeId).toBe("t1");
    expect(moved.tabs[2]?.entries.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(moved.tabs[2]?.index).toBe(1);
    expect(currentPage(moved)?.id).toBe("b");
    expect(reorderTabs(moved, "t1", 2)).toBe(moved);
    expect(reorderTabs(moved, "missing", 0)).toBe(moved);
  });

  test("lands on the nearer end when the place is past the row", () => {
    let session = showPage(emptySession, page("a"), "current", "t1");
    session = showPage(session, page("b"), "new-tab", "t2");
    session = showPage(session, page("c"), "new-tab", "t3");
    expect(reorderTabs(session, "t2", -4).tabs.map((tab) => tab.id)).toEqual(["t2", "t1", "t3"]);
    expect(reorderTabs(session, "t2", 9).tabs.map((tab) => tab.id)).toEqual(["t1", "t3", "t2"]);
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
  test("drops a page the listing lacks, and keeps the notebook and another notebook", () => {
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

});
