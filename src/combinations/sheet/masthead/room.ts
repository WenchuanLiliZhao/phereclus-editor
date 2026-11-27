/* Room.

   The room under the opening, set equal to the room over it. Both are read from the ink: over the opening,
   from the edge of the sheet to the cap line of the bar; under it, from the last baseline of the opening to the
   cap line of the first part of the reading. The top of the sheet is a written value; where the ink stands in
   its box is the face's, so it is read here and the opening carries the difference. */

import { baseline, capLine } from "./line";

/* The room over the opening.

   The top of the sheet is the written value the sheet keeps when it stands alone. A sheet shown inside another
   keeps no padding, and the opening still takes the same room under it. */

function roomOver(opening: HTMLElement, mark: HTMLElement): number {
    const top = Number.parseFloat(getComputedStyle(opening).getPropertyValue("--sheet-top"));
    if (!Number.isFinite(top)) return Number.NaN;
    return top + capLine(mark) - opening.getBoundingClientRect().top;
}

/* The first ink of the reading.

   A section is read from the cap line of its heading, and a part from the cap line of its title.
   A paragraph is read from its own cap line. Matter of another kind is read from its box. */

function firstInk(opening: HTMLElement): { node: HTMLElement; cap: number } | null {
    const next = opening.nextElementSibling as HTMLElement | null;
    if (!next) return null;
    if (next.matches("[data-section]")) {
        const heading = next.querySelector<HTMLElement>(":scope > h2");
        if (!heading) return null;
        const cap = heading.textContent?.trim() ? capLine(heading) : heading.getBoundingClientRect().top;
        return { node: heading, cap };
    }
    if (next.matches("[data-para]")) {
        const heading = next.querySelector<HTMLElement>(":scope > h3");
        if (!heading) return null;
        const cap = heading.textContent?.trim() ? capLine(heading) : heading.getBoundingClientRect().top;
        return { node: heading, cap };
    }
    const cap = next.matches("p") && next.textContent?.trim() ? capLine(next) : next.getBoundingClientRect().top;
    return { node: next, cap };
}

/* The margin under the opening.

   It is the room over the opening, less the part of it that the last line of the opening and the first part
   of the reading already hold inside their boxes. The margin above the first heading collapses into this one. */

export function writeOpeningRoom(opening: HTMLElement, mark: HTMLElement, last: HTMLElement) {
    const room = roomOver(opening, mark);
    if (!Number.isFinite(room)) return;
    const under = opening.getBoundingClientRect().bottom - baseline(last, "last");
    const next = firstInk(opening);
    const above = next ? next.cap - next.node.getBoundingClientRect().top : 0;
    const margin = Math.round((room - under - above) * 100) / 100;
    const current = Number.parseFloat(opening.style.getPropertyValue("--opening-after"));
    if (!Number.isFinite(current) || Math.abs(current - margin) > 0.05) {
        opening.style.setProperty("--opening-after", `${margin}px`);
    }
}

/* The last line of the opening.

   It is the last paragraph of the opening. A byline holds its lines in a block, and the last of them closes the opening. */

function lastLine(opening: HTMLElement): HTMLElement | null {
    const end = opening.lastElementChild as HTMLElement | null;
    if (!end || end.matches("p")) return end;
    return end.querySelector<HTMLElement>(":scope > p:last-of-type");
}

/* The two rooms as they stand.

   Over the opening, from the edge of the sheet to the cap line of the first ink, the bar when the opening has one
   and the title when it has none; under it, from the last baseline of the opening to the first ink of the reading.
   A page that shows the opening reports them. */

export function readOpeningRoom(sheet: HTMLElement, opening: HTMLElement): { over: number; under: number } | null {
    const mark = opening.querySelector<HTMLElement>(":scope > div > div") ?? opening.querySelector<HTMLElement>(":scope > h1");
    const last = lastLine(opening);
    const next = firstInk(opening);
    if (!mark || !last || !next) return null;
    return {
        over: capLine(mark) - sheet.getBoundingClientRect().top,
        under: next.cap - baseline(last, "last"),
    };
}
