# Notes

This folder holds the editor's components. `AGENTS.md` beside this file states what belongs here. An entry records a place where the window parts from a straight use of one of those components.

An entry takes these fields, in this order.

- Opened: the date.
- Why: what the window needed.
- Change: the behaviour, stated as intent.
- Check: the test that proves it, or none yet.
- Used by: the files that depend on it.

## contents-pane

- Opened: 2026-11-12
- Why: The page tree is a pane whose width the reader drags. The guide draws that drag inside `BasicLayout`, which is the frame of the guide. This window does not use that frame.
- Change: `app/renderer/sidebar-pane.ts` rebuilds the drag, the keys, the stored width, and the return to the opening width on a double press. `.rule` in `app/renderer/sidebar.module.scss` draws the edge, and two of its declarations leave the spec and say so.
- Check: none yet.
- Used by: `app/renderer/sidebar.tsx`, `app/renderer/shell.module.scss`.

## directory

- Opened: 2026-11-12
- Why: A row of the page tree holds a title that opens the page, and a control that creates a subpage. `Directory` carries a row from its length, after the pointer has moved four pixels, and the disclosure is the only part of a row that does not carry.
- Change: The title does not stop the press, so the row is carried from its length. A press that stays within four pixels opens the page. The control that opens the page menu stops the press, because `Directory` has no option for a second part of a row that takes only a press.
- Check: `e2e/app-shell.spec.ts`, "a subpage is created under its parent, and a drag moves a page into another", and "dragging a page by its title reorders the sidebar".
- Used by: `app/renderer/sidebar.tsx`.
