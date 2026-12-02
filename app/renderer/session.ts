/**
 * The tabs open in this window, and the pages each tab has shown.
 *
 * A click shows the page in the current tab and records it there. Command-click
 * opens a tab. A later switch uses the same rule: `openWhere` reads the click,
 * and `showPage` applies it. The first page in an empty window opens a tab,
 * because there is no tab to show it in. Back and forward move only the tab
 * that is active. Opening a page after back discards the pages that were ahead.
 * A drag moves a tab along the row. The pages that tab has shown stay with it.
 *
 * An entry id is an address.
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

/** Command-click opens a tab. Any other click keeps the current tab. */
export function openWhere(event: { metaKey: boolean }): OpenWhere {
  return event.metaKey ? "new-tab" : "current";
}

/** The entry the active tab shows. */
export function currentEntry(session: Session): PageRef | null {
  const tab = activeTab(session);
  if (tab === null) return null;
  return tab.entries[tab.index] ?? null;
}

/** The page the active tab shows. */
export function currentPage(session: Session): PageRef | null {
  return currentEntry(session);
}

export function tabViews(session: Session): readonly { id: string; title: string }[] {
  return session.tabs.map((tab) => {
    const stored = tab.entries[tab.index]?.title ?? "";
    return {
      id: tab.id,
      title: stored.length === 0 ? UNTITLED_TITLE : stored,
    };
  });
}

export function canBack(session: Session): boolean {
  const tab = activeTab(session);
  return tab !== null && tab.index > 0;
}

export function canForward(session: Session): boolean {
  const tab = activeTab(session);
  return tab !== null && tab.index < tab.entries.length - 1;
}

/**
 * Show `page`. `tabId` is the id of a tab this call creates.
 * The caller supplies it so the same call stays pure.
 */
export function showPage(session: Session, page: PageRef, where: OpenWhere, tabId: string): Session {
  const named = renamePage(session, page.id, page.title);
  const tab = where === "current" ? activeTab(named) : null;
  if (tab === null) {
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

/**
 * Move one tab to `toIndex` in the order that results.
 * An index past either end lands on that end. The same place, or an unknown tab, leaves the session as it was.
 */
export function reorderTabs(session: Session, tabId: string, toIndex: number): Session {
  const from = session.tabs.findIndex((tab) => tab.id === tabId);
  const tab = session.tabs[from];
  if (tab === undefined) return session;
  const to = Math.min(session.tabs.length - 1, Math.max(0, toIndex));
  if (to === from) return session;
  const tabs = [...session.tabs.slice(0, from), ...session.tabs.slice(from + 1)];
  tabs.splice(to, 0, tab);
  return { tabs, activeId: session.activeId };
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
 * A notebook entry stays. A page of another notebook stays.
 * `presentPageIds` are the page ids in that listing.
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

/** Drop every visit that belongs to one notebook. A tab with none left is closed. */
export function forgetNotebook(session: Session, notebookId: string): Session {
  const gone = new Set<string>();
  for (const tab of session.tabs) {
    for (const entry of tab.entries) {
      const location = locationOf(entry.id);
      if (location !== null && notebookOf(location) === notebookId) gone.add(entry.id);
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
  if (tab === null) return session;
  const index = tab.index + delta;
  if (index < 0 || index >= tab.entries.length) return session;
  return replaceTab(session, { id: tab.id, entries: tab.entries, index });
}
