/**
 * The sidebar of a workspace: which nodes are shown, and in what order.
 * An invalid file is reported as absence. The caller decides whether to keep it.
 */

import {
  SIDEBAR_VERSION,
  TRASH_VERSION,
  type SidebarFile,
  type SidebarItem,
  type TrashEntry,
  type TrashFile,
} from "../contract.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readItems(value: unknown): SidebarItem[] | null {
  if (!Array.isArray(value)) return null;
  const items: SidebarItem[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.id !== "string") return null;
    const children = readItems(entry.children);
    if (children === null) return null;
    items.push({ id: entry.id, children });
  }
  return items;
}

/** Read a sidebar file. Invalid text yields null. */
export function parseSidebar(text: string): SidebarFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== SIDEBAR_VERSION) return null;
  const items = readItems(parsed.items);
  if (items === null) return null;
  return { version: SIDEBAR_VERSION, items };
}

function readEntries(value: unknown): TrashEntry[] | null {
  if (!Array.isArray(value)) return null;
  const entries: TrashEntry[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.id !== "string") return null;
    if (entry.parentId !== null && typeof entry.parentId !== "string") return null;
    if (typeof entry.index !== "number" || !Number.isInteger(entry.index) || entry.index < 0) {
      return null;
    }
    entries.push({ id: entry.id, parentId: entry.parentId, index: entry.index });
  }
  return entries;
}

/** Read a trash file. Invalid text yields null. */
export function parseTrash(text: string): TrashFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== TRASH_VERSION) return null;
  const entries = readEntries(parsed.entries);
  if (entries === null) return null;
  return { version: TRASH_VERSION, entries };
}

function byCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/**
 * Keep recorded nodes that are present, the first time each id appears.
 * Ids in `aside` are marked after that walk, so a recorded copy stays and an
 * aside id is not inserted. Any other present id is appended at the root, in
 * code-unit order.
 */
export function reconcile(
  items: readonly SidebarItem[],
  present: readonly string[],
  aside: readonly string[] = [],
): SidebarItem[] {
  const presentIds = new Set(present);
  const seen = new Set<string>();
  const walk = (list: readonly SidebarItem[]): SidebarItem[] => {
    const next: SidebarItem[] = [];
    for (const item of list) {
      if (!presentIds.has(item.id) || seen.has(item.id)) continue;
      seen.add(item.id);
      next.push({ id: item.id, children: walk(item.children) });
    }
    return next;
  };
  const kept = walk(items);
  for (const id of aside) seen.add(id);
  const extra = present.filter((id) => !seen.has(id)).sort(byCodeUnit);
  for (const id of extra) kept.push({ id, children: [] });
  return kept;
}

function cloneItem(item: SidebarItem): SidebarItem {
  return { id: item.id, children: item.children.map(cloneItem) };
}

/** Lift one node, with the nodes it holds, out of the tree. */
export function removeNode(
  items: readonly SidebarItem[],
  id: string,
): { items: SidebarItem[]; removed: SidebarItem | null } {
  let removed: SidebarItem | null = null;
  const walk = (list: readonly SidebarItem[]): SidebarItem[] => {
    const next: SidebarItem[] = [];
    for (const item of list) {
      if (item.id === id) {
        removed = cloneItem(item);
        continue;
      }
      next.push({ id: item.id, children: walk(item.children) });
    }
    return next;
  };
  return { items: walk(items), removed };
}

/**
 * Insert `node` among the children of `parentId`, or at the root when
 * `parentId` is null. An index past the end appends. A missing parent yields null.
 */
export function insertNode(
  items: readonly SidebarItem[],
  parentId: string | null,
  index: number,
  node: SidebarItem,
): SidebarItem[] | null {
  const placed = cloneItem(node);
  if (parentId === null) {
    const next = items.map(cloneItem);
    next.splice(Math.min(index, next.length), 0, placed);
    return next;
  }
  let found = false;
  const walk = (list: readonly SidebarItem[]): SidebarItem[] =>
    list.map((item) => {
      if (item.id !== parentId) return { id: item.id, children: walk(item.children) };
      found = true;
      const children = item.children.map(cloneItem);
      children.splice(Math.min(index, children.length), 0, placed);
      return { id: item.id, children };
    });
  const next = walk(items);
  return found ? next : null;
}

function findItem(items: readonly SidebarItem[], id: string): SidebarItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const nested = findItem(item.children, id);
    if (nested !== null) return nested;
  }
  return null;
}

function holds(items: readonly SidebarItem[], id: string): boolean {
  for (const item of items) {
    if (item.id === id || holds(item.children, id)) return true;
  }
  return false;
}

/** Whether `id` is `ancestorId`, or a node held inside it. */
export function contains(items: readonly SidebarItem[], ancestorId: string, id: string): boolean {
  const ancestor = findItem(items, ancestorId);
  if (ancestor === null) return false;
  return ancestor.id === id || holds(ancestor.children, id);
}

/** The text of a sidebar file, with a trailing newline. */
export function formatSidebar(items: readonly SidebarItem[]): string {
  return JSON.stringify({ version: SIDEBAR_VERSION, items }, null, 2) + "\n";
}

/** The text of a trash file, with a trailing newline. */
export function formatTrash(entries: readonly TrashEntry[]): string {
  return JSON.stringify({ version: TRASH_VERSION, entries }, null, 2) + "\n";
}
