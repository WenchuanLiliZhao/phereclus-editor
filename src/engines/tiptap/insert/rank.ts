/**
 * The order of the rows a menu offers for a search.
 * A label that is the search stands before one that only begins with it,
 * and that before one that only contains it.
 */

import type { DropdownEntry, DropdownGroup, DropdownItem } from "../../../components/dropdown";

function queryRank(label: string, needle: string): number {
  const text = label.toLowerCase();
  if (text === needle) return 0;
  if (needle.length > 0 && text.startsWith(needle)) return 1;
  return 2;
}

export function rankedByQuery<T extends { label: string }>(items: readonly T[], needle: string): T[] {
  if (needle === "") return [...items];
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => queryRank(left.item.label, needle) - queryRank(right.item.label, needle) || left.index - right.index)
    .map((entry) => entry.item);
}

export function isGroup(entry: DropdownEntry): entry is DropdownGroup {
  return "items" in entry;
}

export function isNamedItem(entry: DropdownEntry): entry is DropdownItem & { label: string } {
  return !isGroup(entry) && typeof entry.label === "string";
}
