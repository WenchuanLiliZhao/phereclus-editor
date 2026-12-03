/**
 * The tabs a later launch opens, in the order of the row.
 * Each tab keeps the place it shows. The pages it showed before stay with this window.
 * A place the folder no longer has is left out. The caller supplies that decision as a missing title.
 */

import type { ReadingTab } from "../contract.ts";
import { addressOf, locationOf } from "./address.ts";
import type { OpenTab, Session } from "./session.ts";

/** The row a later launch opens. `active` is the index of the tab in front. */
export function rowOf(session: Session): { tabs: ReadingTab[]; active: number } {
  const tabs: ReadingTab[] = [];
  let active = 0;
  for (const tab of session.tabs) {
    const entry = tab.entries[tab.index];
    if (entry === undefined) continue;
    const location = locationOf(entry.id);
    if (location === null) continue;
    if (tab.id === session.activeId) active = tabs.length;
    tabs.push(location);
  }
  if (tabs.length === 0) return { tabs: [], active: 0 };
  return { tabs, active };
}

/**
 * The session those tabs open.
 * `titleOf` returns null when that place is gone, and the tab is left out.
 * The result is null when none remain. The tab that was in front stays in front.
 * When that tab was left out, the nearest tab before it is shown, or the first that remains.
 */
export function sessionOfTabs(
  tabs: readonly ReadingTab[],
  active: number,
  titleOf: (tab: ReadingTab) => string | null,
): Session | null {
  const open: OpenTab[] = [];
  const wanted = tabs.length === 0 ? 0 : Math.min(Math.max(active, 0), tabs.length - 1);
  let chosen = -1;
  let before = -1;
  let after = -1;
  for (let index = 0; index < tabs.length; index += 1) {
    const tab = tabs[index];
    if (tab === undefined) continue;
    const title = titleOf(tab);
    if (title === null) continue;
    open.push({
      id: `tab-${open.length + 1}`,
      entries: [{ id: addressOf(tab), title }],
      index: 0,
    });
    const kept = open.length - 1;
    if (index === wanted) chosen = kept;
    else if (index < wanted) before = kept;
    else if (after < 0) after = kept;
  }
  if (open.length === 0) return null;
  const keptIndex = chosen >= 0 ? chosen : before >= 0 ? before : after;
  const activeTab = open[keptIndex];
  if (activeTab === undefined) return null;
  return { tabs: open, activeId: activeTab.id };
}

