/* Room.

   The room between the sections, set equal to the room from the mark to the first section.
   Both are read from the ink. The mark and the box after it stay where the values put them, in every band;
   the gap between the sections follows, because the bearing of the face is not a written length. */

import { inkRight, wordInk } from "../contents/ink";

/* The two rooms.

   The first is from the mark's ink to the first word. The second is from that word to the next.
   A bar whose mark has not loaded, or that holds fewer than two sections, has nothing to compare. */

export type MarkRoom = {
    toFirst: number;
    between: number;
};

export function readMarkRoom(bar: HTMLElement): MarkRoom | null {
    const name = bar.querySelector<HTMLElement>(":scope > div > a");
    const links = [...bar.querySelectorAll<HTMLElement>(":scope nav a")];
    if (!name || links.length < 2) return null;
    const mark = inkRight(name);
    const first = wordInk(links[0]);
    const second = wordInk(links[1]);
    if (mark === null || !first || !second) return null;
    return {
        toFirst: first.left - mark,
        between: second.left - first.right,
    };
}

/* The correction on the gap between the sections.

   The gap already holds the insets. This adds only the difference the face leaves,
   and leaves it when the reading has not changed. */

export function writeMarkRoom(bar: HTMLElement) {
    const nav = bar.querySelector<HTMLElement>("nav");
    const room = readMarkRoom(bar);
    if (!nav || !room) return;
    const current = Number.parseFloat(nav.style.getPropertyValue("--word-room"));
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.round((base + room.toFirst - room.between) * 100) / 100;
    if (!Number.isFinite(current) || Math.abs(current - next) > 0.05) {
        nav.style.setProperty("--word-room", `${next}px`);
    }
}
