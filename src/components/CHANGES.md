# Pre-changes

This is the record of the changes made in `src/components/` ahead of the `phereclus` package. `AGENTS.md` in this folder states how a change is judged, how a copy is made, and how an entry is raised.

An entry takes these fields, in this order.

- Kind: `fork`, `new`, `value`, or `note`.
- Base: the `phereclus` version pinned when the entry opened, the commit, and whether the source had uncommitted changes.
- Source: the path in `design-system/site/src` that the change belongs to.
- Copy: the path in `editor/`, or `none` for a note.
- Opened: the date.
- Why: what the editor needed that the package did not give.
- Change: each behaviour, drawing, or value that differs from the source, stated as intent.
- Check: the test that proves the change.
- Used by: the files in `editor/` that depend on the change.
- Guide: the pages and the `AGENTS.md` sections that must change when it is raised.

## contents-pane

- Kind: `note`
- Base: `phereclus` 0.1.4; commit `0fd9222`; the package directory had uncommitted changes when 0.1.4 was published.
- Source: `design-system/site/src/combinations/basic-layout`
- Copy: none
- Opened: 2026-11-12
- Why: The page tree is a pane whose width the reader drags. The package draws that drag inside `BasicLayout` and does not export it, and `BasicLayout` is the frame of the guide, not of this window.
- Change: `app/renderer/sidebar-pane.ts` rebuilds the drag, the keys, the stored width, and the return to the opening width on a double press. `.rule` in `app/renderer/sidebar.module.scss` draws the edge, and two of its declarations leave the spec and say so.
- Check: none yet.
- Used by: `app/renderer/sidebar.tsx`, `app/renderer/shell.module.scss`.
- Guide: whether the pane becomes a component of its own, with a review page, is to be decided when it is raised.

## directory

- Kind: `note`
- Base: `phereclus` 0.1.4; commit `0fd9222`; `site/src/components/directory` had no uncommitted changes.
- Source: `design-system/site/src/components/directory`
- Copy: none
- Opened: 2026-11-12
- Why: A row of the page tree holds a title that opens the page. `Directory` carries a row after a movement of four pixels from any point of it, so a press on the title that moved slightly became a carry and the page did not open.
- Change: The title in `app/renderer/sidebar.tsx` stops `pointerdown`, so that a press on it is never a carry. A carry begins from the part of the row before the title. `Directory` has no option for a part of a row that takes only a press.
- Check: `e2e/app-shell.spec.ts`, "a subpage is created under its parent, and a drag moves a page into another".
- Used by: `app/renderer/sidebar.tsx`.
- Guide: the section Directory in `design-system/site/src/components/AGENTS.md`, and the review page `design-system/site/src/page-collections/components/pages/directory`.
