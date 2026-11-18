/**
 * The tabs open in this window, and the pages each tab has shown.
 *
 * A click shows the page in the current tab and records it there. Command-click
 * opens a tab. A later switch uses the same rule: `openWhere` reads the click,
 * and `showPage` applies it. The first page in an empty window opens a tab,
 * because there is no tab to show it in. Back and forward move only the tab
 * that is active. Opening a page after back discards the pages that were ahead.
 *
 * An entry id is an address. The trash tab is not a page. It keeps one entry,
 * the trash it lists, and it records no visits. Opening it again replaces that
 * entry and activates the one tab. A page chosen from the list never records
 * a visit on it.
 */

import { UNTITLED_TITLE } from "../contract.ts";
import { locationOf, notebookOf } from "./address.ts";

export type PageRef = {
  id: string;
  title: string;
};

/** `current` shows the page in the active tab. `new-tab` opens a tab. */
export type OpenWhere = "current" | "new-tab";

/**
 * One tab. `entries` are the pages it has shown, oldest first.
 * `index` is the page it shows now.
 */
export type OpenTab = {
  id: string;
  entries: readonly PageRef[];
  index: number;
};

export type Session = {
  tabs: readonly OpenTab[];
  activeId: string | null;
};

export const emptySession: Session = { tabs: [], activeId: null };

/** The one tab that lists the trash. It is not a page, and it keeps no visits. */
export const trashTabId = "trash";

/** Command-click opens a tab. Any other click keeps the current tab. */
export function openWhere(event: { metaKey: boolean }): OpenWhere {
  return event.metaKey ? "new-tab" : "current";
}

/** The entry the active tab shows. The trash tab has one, and `currentPage` skips it. */
export function currentEntry(session: Session): PageRef | null {
  const tab = activeTab(session);
  if (tab === null) return null;
  return tab.entries[tab.index] ?? null;
}

/** The page the active tab shows. The trash tab shows none. */
export function currentPage(session: Session): PageRef | null {
  const tab = activeTab(session);
  if (tab === null || tab.id === trashTabId) return null;
  return currentEntry(session);
}

export function tabViews(session: Session): readonly { id: string; title: string }[] {
  return session.tabs.map((tab) => {
    const stored = tab.entries[tab.index]?.title ?? "";
    return {
      id: tab.id,
      title: tab.id === trashTabId ? "Trash" : stored.length === 0 ? UNTITLED_TITLE : stored,
    };
  });
}

export function canBack(session: Session): boolean {
  const tab = activeTab(session);
  return tab !== null && tab.id !== trashTabId && tab.index > 0;
}

export function canForward(session: Session): boolean {
  const tab = activeTab(session);
  return tab !== null && tab.id !== trashTabId && tab.index < tab.entries.length - 1;
}

/**
 * Show `page`. `tabId` is the id of a tab this call creates.
 * The caller supplies it so the same call stays pure.
 * The trash tab records no visit. While it is active, `current` opens a page tab.
 */
export function showPage(session: Session, page: PageRef, where: OpenWhere, tabId: string): Session {
  const named = renamePage(session, page.id, page.title);
  const tab = where === "current" ? activeTab(named) : null;
  if (tab === null || tab.id === trashTabId) {
    return {
      tabs: [...named.tabs, { id: tabId, entries: [page], index: 0 }],
      activeId: tabId,
    };
  }
  const shown = tab.entries[tab.index];
  if (shown !== undefined && shown.id === page.id) return named;
  const entries = [...tab.entries.slice(0, tab.index + 1), page];
  return replaceTab(named, { id: tab.id, entries, index: entries.length - 1 });
}

/**
 * Open the trash named by `entry`.
 * The one trash tab is appended, or, when it is already open, its entry is
 * replaced and the tab becomes active. The tab records no visits.
 */
export function openTrash(session: Session, entry: PageRef): Session {
  const existing = session.tabs.find((tab) => tab.id === trashTabId);
  if (existing !== undefined) {
    const shown = existing.entries[existing.index];
    const same =
      existing.entries.length === 1 &&
      existing.index === 0 &&
      shown !== undefined &&
      shown.id === entry.id &&
      shown.title === entry.title;
    if (same) {
      if (session.activeId === trashTabId) return session;
      return { tabs: session.tabs, activeId: trashTabId };
    }
    return {
      tabs: session.tabs.map((tab) =>
        tab.id === trashTabId ? { id: trashTabId, entries: [entry], index: 0 } : tab,
      ),
      activeId: trashTabId,
    };
  }
  return {
    tabs: [...session.tabs, { id: trashTabId, entries: [entry], index: 0 }],
    activeId: trashTabId,
  };
}

/**
 * Open a page chosen from the trash list.
 * The first page tab already showing it becomes active. Otherwise a page tab is appended.
 * The trash tab stays, and it gains no visit. The command key is not an argument.
 * `tabId` is the id of a tab this call creates.
 */
export function openTrashedPage(session: Session, page: PageRef, tabId: string): Session {
  const named = renamePage(session, page.id, page.title);
  const existing = named.tabs.find((tab) => tab.id !== trashTabId && tab.entries[tab.index]?.id === page.id);
  if (existing !== undefined) {
    if (named.activeId === existing.id) return named;
    return { tabs: named.tabs, activeId: existing.id };
  }
  return {
    tabs: [...named.tabs, { id: tabId, entries: [page], index: 0 }],
    activeId: tabId,
  };
}

export function back(session: Session): Session {
  return step(session, -1);
}

export function forward(session: Session): Session {
  return step(session, 1);
}

export function activateTab(session: Session, tabId: string): Session {
  if (session.activeId === tabId) return session;
  if (!session.tabs.some((tab) => tab.id === tabId)) return session;
  return { tabs: session.tabs, activeId: tabId };
}

export function closeTab(session: Session, tabId: string): Session {
  const index = session.tabs.findIndex((tab) => tab.id === tabId);
  if (index < 0) return session;
  const tabs = session.tabs.filter((tab) => tab.id !== tabId);
  if (session.activeId !== tabId) return { tabs, activeId: session.activeId };
  const neighbour = tabs[index - 1] ?? tabs[index];
  return { tabs, activeId: neighbour?.id ?? null };
}

/** Give every recorded visit of `pageId` the title the page now has. */
export function renamePage(session: Session, pageId: string, title: string): Session {
  let changed = false;
  const tabs = session.tabs.map((tab) => {
    let tabChanged = false;
    const entries = tab.entries.map((entry) => {
      if (entry.id !== pageId || entry.title === title) return entry;
      tabChanged = true;
      changed = true;
      return { id: entry.id, title };
    });
    if (!tabChanged) return tab;
    return { id: tab.id, entries, index: tab.index };
  });
  if (!changed) return session;
  return { tabs, activeId: session.activeId };
}

/**
 * Drop visits that belong to a notebook the folder no longer has.
 * Home and settings stay. An address that names no place is dropped with them.
 */
export function forgetMissingNotebooks(session: Session, notebookIds: ReadonlySet<string>): Session {
  const gone = new Set<string>();
  for (const tab of session.tabs) {
    for (const entry of tab.entries) {
      const location = locationOf(entry.id);
      if (location === null) {
        gone.add(entry.id);
        continue;
      }
      const notebookId = notebookOf(location);
      if (notebookId !== null && !notebookIds.has(notebookId)) gone.add(entry.id);
    }
  }
  return forgetPages(session, gone);
}

/**
 * Drop visits of pages that one notebook's listing no longer has.
 * A notebook entry and a trash entry stay. A page of another notebook stays.
 * `presentPageIds` are the page ids in that listing, in the tree and in the trash.
 * An address that names no place is dropped with the missing pages.
 */
export function forgetMissingPages(
  session: Session,
  notebookId: string,
  presentPageIds: ReadonlySet<string>,
): Session {
  const gone = new Set<string>();
  for (const tab of session.tabs) {
    for (const entry of tab.entries) {
      const location = locationOf(entry.id);
      if (location === null) {
        gone.add(entry.id);
        continue;
      }
      if (location.kind === "page" && location.notebookId === notebookId && !presentPageIds.has(location.pageId)) {
        gone.add(entry.id);
      }
    }
  }
  return forgetPages(session, gone);
}

/** Drop visits of pages that are gone. A tab with none left is closed. */
export function forgetPages(session: Session, ids: ReadonlySet<string>): Session {
  if (ids.size === 0) return session;
  let changed = false;
  const tabs: OpenTab[] = [];
  for (const tab of session.tabs) {
    if (!tab.entries.some((entry) => ids.has(entry.id))) {
      tabs.push(tab);
      continue;
    }
    changed = true;
    const entries = tab.entries.filter((entry) => !ids.has(entry.id));
    if (entries.length === 0) continue;
    const keptBefore = tab.entries.slice(0, tab.index + 1).filter((entry) => !ids.has(entry.id)).length;
    tabs.push({ id: tab.id, entries, index: Math.max(0, keptBefore - 1) });
  }
  if (!changed) return session;
  if (tabs.some((tab) => tab.id === session.activeId)) return { tabs, activeId: session.activeId };
  const previous = session.tabs.findIndex((tab) => tab.id === session.activeId);
  const neighbour = tabs[previous - 1] ?? tabs[previous] ?? tabs.at(-1);
  return { tabs, activeId: neighbour?.id ?? null };
}

function activeTab(session: Session): OpenTab | null {
  if (session.activeId === null) return null;
  return session.tabs.find((tab) => tab.id === session.activeId) ?? null;
}

function replaceTab(session: Session, tab: OpenTab): Session {
  return {
    tabs: session.tabs.map((item) => (item.id === tab.id ? tab : item)),
    activeId: session.activeId,
  };
}

function step(session: Session, delta: -1 | 1): Session {
  const tab = activeTab(session);
  if (tab === null || tab.id === trashTabId) return session;
  const index = tab.index + delta;
  if (index < 0 || index >= tab.entries.length) return session;
  return replaceTab(session, { id: tab.id, entries: tab.entries, index });
}
