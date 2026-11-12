/**
 * Combine a recorded sibling order with the pages that are present.
 * Recorded ids that are present stay in that order, and duplicates are
 * dropped. Present ids that were not recorded are appended in code-unit order.
 */

export function mergeChildren(
  recorded: readonly string[] | null,
  present: readonly string[],
): string[] {
  const presentIds = new Set(present);
  const kept: string[] = [];
  const seen = new Set<string>();
  if (recorded !== null) {
    for (const id of recorded) {
      if (!presentIds.has(id) || seen.has(id)) {
        continue;
      }
      kept.push(id);
      seen.add(id);
    }
  }
  const extra = present.filter((id) => !seen.has(id));
  extra.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return kept.concat(extra);
}
