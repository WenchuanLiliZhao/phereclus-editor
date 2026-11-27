/* Record.

   The dots that part the parts of the line. The stylesheet stands each dot at the middle of the room it parts; where
   the face sets its ink in height is the face's, so it is read here, and the dot is raised from that reading to the
   middle of the capitals of the record. A part that opens a line has no part before it, so its dot is not shown.
   The dots do not move the line: the lift is an offset, and a dot not shown keeps its place.
   An item that draws a ground, as a pill does, is marked, because its edge parts it and no dot stands beside it; the
   room beside it is set from the width of the dot's ink, which is read here with its height. */

import { capHeight, glyphInk, inkRun } from "./line";

/* The dot, as the stylesheet sets it. */

export const separator = "\u00b7";

/* The dots that are shown, as they stand.

   A dot takes no width, and its box stands at the start of its item, moved by its margin, so the middle of its
   advance is read from them, and the middle of its ink from the face; its height is the face's, raised by the offset
   the stylesheet gives it. Each is given with the white before it and after it, from ink to ink, and how far the
   middle of its ink stands over the middle of the capitals of the record. The part before the first item ends where
   the given ink ends; with none given, the first item has no part before it. Read at the size the record is drawn. */

export type ShownDot = { before: number; after: number; rise: number };

export function readDots(record: HTMLElement, end: number | null): ShownDot[] {
    const glyph = glyphInk(record, separator);
    if (!glyph) return [];
    const middle = capHeight(record) / 2;
    const dots: ShownDot[] = [];
    let before = end;
    for (const item of record.querySelectorAll<HTMLElement>(":scope > span")) {
        const run = inkRun(item);
        if (!run) continue;
        const drawn = getComputedStyle(item, "::before");
        if (before !== null && drawn.content !== "none" && drawn.visibility !== "hidden") {
            const centre = item.getBoundingClientRect().left + Number.parseFloat(drawn.marginLeft) + glyph.offset;
            dots.push({
                before: centre - glyph.width / 2 - before,
                after: run.left - centre - glyph.width / 2,
                rise: glyph.middle - (Number.parseFloat(drawn.top) || 0) - middle,
            });
        }
        before = run.right;
    }
    return dots;
}

/* The grounds of the line, as they stand.

   For each item that draws a ground: the white from the ink before it to its edge, and from its edge to the ink
   after it; the room from that ink to the word inside the ground, and from the word to the next ink; and whether a
   dot stands on either side of it. A ground that opens a line, or closes the last, has no white on that side. */

export type ShownGround = { before: number | null; after: number | null; wordBefore: number | null; wordAfter: number | null; dotted: boolean };

export function readGrounds(record: HTMLElement, end: number | null): ShownGround[] {
    const items = [...record.querySelectorAll<HTMLElement>(":scope > span")];
    const runs = items.map((item) => inkRun(item));
    const grounds: ShownGround[] = [];
    items.forEach((item, index) => {
        const run = runs[index];
        if (!item.hasAttribute("data-ground") || !run) return;
        const edge = (item.firstElementChild ?? item).getBoundingClientRect();
        const previous = index > 0 ? (runs[index - 1]?.right ?? null) : end;
        const next = runs[index + 1]?.left ?? null;
        const opens = item.hasAttribute("data-opens-line");
        const closes = items[index + 1]?.hasAttribute("data-opens-line") ?? true;
        grounds.push({
            before: previous === null || opens ? null : edge.left - previous,
            after: next === null || closes ? null : next - edge.right,
            wordBefore: previous === null || opens ? null : run.left - previous,
            wordAfter: next === null || closes ? null : next - run.right,
            dotted: [item, items[index + 1]].some((beside) => beside && getComputedStyle(beside, "::before").content !== "none"),
        });
    });
    return grounds;
}

/* Whether an item draws a ground.

   It does where the element it holds paints a ground or an edge. */

function drawsGround(item: HTMLElement): boolean {
    const held = item.firstElementChild;
    if (!held) return false;
    const style = getComputedStyle(held);
    const clear = /^transparent$|,\s*0\)$|\/\s*0\)$/.test(style.backgroundColor);
    return !clear || Number.parseFloat(style.borderTopWidth) > 0;
}

/* The dots and the grounds of one line.

   The name is the part before the first item where the byline stands in a row; otherwise the first item opens the
   line. The grounds are marked first, because the room beside a ground decides where the line breaks. A part opens a
   line where it stands under the part before it. */

export function writeRecord(record: HTMLElement, name: HTMLElement | null) {
    const dot = glyphInk(record, separator);
    if (dot) {
        const values = { "--record-dot-lift": capHeight(record) / 2 - dot.middle, "--record-dot-width": dot.width };
        for (const [property, value] of Object.entries(values)) {
            const rounded = Math.round(value * 100) / 100;
            const current = Number.parseFloat(record.style.getPropertyValue(property));
            if (!Number.isFinite(current) || Math.abs(current - rounded) > 0.05) record.style.setProperty(property, `${rounded}px`);
        }
    }
    const items = [...record.querySelectorAll<HTMLElement>(":scope > span")];
    for (const item of items) {
        const ground = drawsGround(item);
        if (item.hasAttribute("data-ground") !== ground) item.toggleAttribute("data-ground", ground);
    }
    let before: HTMLElement | null = name;
    for (const item of items) {
        const opens = !before || item.getBoundingClientRect().top >= before.getBoundingClientRect().bottom - 0.5;
        if (item.hasAttribute("data-opens-line") !== opens) item.toggleAttribute("data-opens-line", opens);
        before = item;
    }
}
