/**
 * The tabs of this window, kept across a refresh.
 * The store is the document's session storage. It ends when the window does.
 * A new window starts at home. The opened folder is not stored here.
 * An id is not checked here. The shell refuses an id outside the grammar, and
 * the window drops a notebook or page the listing no longer has.
 */

import { locationOf } from "./address.ts";
import { emptySession, type Session } from "./session.ts";

export const WINDOW_SESSION_KEY = "phereclus.window-session";

const WINDOW_SESSION_VERSION = 1;

const tabIdPattern = /^tab-[1-9][0-9]*$/;

type StoredEntry = { id: string; title: string };

type StoredTab = {
  id: string;
  entries: readonly StoredEntry[];
  index: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function addressAccepted(id: string): boolean {
  return locationOf(id) !== null;
}

/** A tab left by the old trash list. It is not restored. */
function legacyTrashTab(tab: StoredTab): boolean {
  return tab.id === "trash";
}

function isEntry(value: unknown): value is StoredEntry {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" && addressAccepted(value.id);
}

function isTab(value: unknown): value is StoredTab {
  if (!isRecord(value) || typeof value.id !== "string" || !Array.isArray(value.entries)) return false;
  if (typeof value.index !== "number" || !Number.isInteger(value.index)) return false;
  if (value.entries.length === 0 || value.index < 0 || value.index >= value.entries.length) return false;
  return value.entries.every(isEntry);
}

function sessionOf(tabs: readonly StoredTab[], activeId: string | null): Session {
  return {
    tabs: tabs.map((tab) => ({
      id: tab.id,
      index: tab.index,
      entries: tab.entries.map((entry) => ({ id: entry.id, title: entry.title })),
    })),
    activeId,
  };
}

/** The session last written for this window. A value that fails a check is an empty session. */
export function readWindowSession(storage: Storage): Session {
  let raw: string | null;
  try {
    raw = storage.getItem(WINDOW_SESSION_KEY);
  } catch {
    return emptySession;
  }
  if (raw === null) return emptySession;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptySession;
  }
  if (!isRecord(parsed) || parsed.version !== WINDOW_SESSION_VERSION || !Array.isArray(parsed.tabs)) return emptySession;
  const tabs: StoredTab[] = [];
  for (const value of parsed.tabs) {
    if (!isTab(value)) return emptySession;
    if (legacyTrashTab(value)) continue;
    tabs.push(value);
  }
  const ids = new Set<string>();
  for (const tab of tabs) {
    if (ids.has(tab.id)) return emptySession;
    ids.add(tab.id);
    if (!tabIdPattern.test(tab.id)) return emptySession;
  }
  if (tabs.length === 0 || typeof parsed.activeId !== "string") return emptySession;
  if (ids.has(parsed.activeId)) return sessionOf(tabs, parsed.activeId);
  // The old trash tab is dropped. When it was the tab in front, the last tab that remains is shown.
  if (parsed.activeId !== "trash") return emptySession;
  const activeId = tabs.at(-1)?.id ?? null;
  if (activeId === null) return emptySession;
  return sessionOf(tabs, activeId);
}

/** Replace the stored session. The caller catches a store that refuses the write. */
export function writeWindowSession(storage: Storage, session: Session): void {
  const stored = {
    version: WINDOW_SESSION_VERSION,
    tabs: session.tabs.map((tab) => ({
      id: tab.id,
      entries: tab.entries.map((entry) => ({ id: entry.id, title: entry.title })),
      index: tab.index,
    })),
    activeId: session.activeId,
  };
  storage.setItem(WINDOW_SESSION_KEY, JSON.stringify(stored));
}

/** The highest `N` in a `tab-N` id, or 0 when the session has none. */
export function tabCounter(session: Session): number {
  let highest = 0;
  for (const tab of session.tabs) {
    const match = tabIdPattern.exec(tab.id);
    if (match === null) continue;
    const value = Number(tab.id.slice(4));
    if (value > highest) highest = value;
  }
  return highest;
}
