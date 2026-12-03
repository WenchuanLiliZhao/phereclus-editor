import { describe, expect, test } from "vitest";
import type { ReadingTab } from "../contract.ts";
import { pageAddress } from "./address.ts";
import { rowOf, sessionOfTabs } from "./reading-tabs.ts";
import { showPage, type Session } from "./session.ts";

const notebookId = "fieldN0tebook0aaaaaaa";
const draftId = "draftPage0yyyyyyyyyyy";
const notesId = "n0tesPage0xxxxxxxxxxx";

function titleOf(gone: ReadonlySet<string>) {
  return (tab: ReadingTab): string | null => {
    switch (tab.kind) {
      case "home":
        return "Home";
      case "settings":
        return "Settings";
      case "notebook":
        return gone.has(tab.notebookId) ? null : "Field notes";
      case "notebookSettings":
        return gone.has(tab.notebookId) ? null : "Settings";
      case "page":
        if (gone.has(tab.pageId)) return null;
        return tab.pageId === draftId ? "Draft" : "Notes";
    }
  };
}

describe("reading tabs", () => {
  test("the row keeps the order and the tab in front", () => {
    let session: Session = { tabs: [], activeId: null };
    session = showPage(session, { id: "home", title: "Home" }, "current", "tab-1");
    session = showPage(session, { id: pageAddress(notebookId, draftId), title: "Draft" }, "new-tab", "tab-2");
    session = showPage(session, { id: pageAddress(notebookId, notesId), title: "Notes" }, "new-tab", "tab-3");
    const notes = session.tabs[2];
    const home = session.tabs[0];
    const draft = session.tabs[1];
    if (notes === undefined || home === undefined || draft === undefined) throw new Error("The row was not opened.");
    session = { tabs: [notes, home, draft], activeId: "tab-3" };
    expect(rowOf(session)).toEqual({
      active: 0,
      tabs: [
        { kind: "page", notebookId, pageId: notesId },
        { kind: "home" },
        { kind: "page", notebookId, pageId: draftId },
      ],
    });
  });

  test("a place that is gone is left out, and the tab before it is shown", () => {
    const tabs: ReadingTab[] = [
      { kind: "home" },
      { kind: "page", notebookId, pageId: draftId },
      { kind: "page", notebookId, pageId: notesId },
    ];
    const session = sessionOfTabs(tabs, 1, titleOf(new Set([draftId])));
    expect(session?.activeId).toBe("tab-1");
    expect(session?.tabs.map((tab) => tab.entries[0]?.title)).toEqual(["Home", "Notes"]);
  });

  test("an empty row is no session", () => {
    expect(sessionOfTabs([], 0, titleOf(new Set()))).toBeNull();
  });
});
