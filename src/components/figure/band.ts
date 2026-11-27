/* The side band.

   Whether a column of controls fits in the room beside a centered drawing.
   That room is known only once the figure has been laid out, so it is read from the laid out boxes. */

/* How far a box may stand from the middle and still be read as centered. */

const centered = 1;

/* The sides a column may ask for. */

export type SidePlace = "start" | "end";

/* The plate.

   The in-flow matter, the strip set aside. Its height is the room a column is set against,
   and it does not grow when the strip is later set along the bottom. */

function plateHeight(matter: HTMLElement, panel: HTMLElement): number {
    let height = 0;
    for (const child of matter.children) {
        if (child === panel || !(child instanceof HTMLElement)) continue;
        height = Math.max(height, child.getBoundingClientRect().height);
    }
    return height;
}

/* The room a column may occupy.

   The height of the plate, and the inset the frame draws above and below it. */

function columnRoom(matter: HTMLElement, panel: HTMLElement): number {
    const style = getComputedStyle(matter);
    const above = parseFloat(style.paddingTop) || 0;
    const below = parseFloat(style.paddingBottom) || 0;
    return plateHeight(matter, panel) + above + below;
}

/* The width the plate fills.

   A box as wide as this is the plate itself. The drawing is the box that stands inside it. */

function plateWidth(matter: HTMLElement): number {
    const style = getComputedStyle(matter);
    const inset = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    return matter.clientWidth - inset;
}

/* The drawing.

   The widest box that is centered on the plate and narrower than the plate.
   A label inside the drawing is narrower still, so the drawing is the one that is kept. */

function drawing(matter: HTMLElement, panel: HTMLElement): HTMLElement | null {
    const matterBox = matter.getBoundingClientRect();
    const mid = (matterBox.left + matterBox.right) / 2;
    const limit = plateWidth(matter) - centered;
    let best: HTMLElement | null = null;
    let bestWidth = 0;

    const visit = (node: Element) => {
        if (!(node instanceof HTMLElement) || node === panel || panel.contains(node)) return;
        const box = node.getBoundingClientRect();
        const middle = (box.left + box.right) / 2;
        const narrow = box.width > 0 && box.height > 0 && box.width < limit;
        const onMiddle = Math.abs(middle - mid) <= centered;
        if (narrow && onMiddle && box.width > bestWidth) {
            best = node;
            bestWidth = box.width;
        }
        for (const child of node.children) visit(child);
    };

    for (const child of matter.children) visit(child);
    return best;
}

/* The free band on one side.

   From the inner edge of the frame to the drawing. The end is the trailing side of the inline direction. */

function band(matter: HTMLElement, anchor: HTMLElement, place: SidePlace): number {
    const matterBox = matter.getBoundingClientRect();
    const anchorBox = anchor.getBoundingClientRect();
    const style = getComputedStyle(matter);
    const endIsRight = style.direction !== "rtl";
    const atRight = place === "end" ? endIsRight : !endIsRight;
    if (atRight) {
        const edge = parseFloat(style.borderRightWidth) || 0;
        return matterBox.right - edge - anchorBox.right;
    }
    const edge = parseFloat(style.borderLeftWidth) || 0;
    return anchorBox.left - (matterBox.left + edge);
}

/* The column, at the size it takes before the frame stretches it.

   A copy is measured, so the reading does not move the strip the page is observing. */

function columnSize(panel: HTMLElement, place: SidePlace): { width: number; height: number } {
    const probe = panel.cloneNode(true) as HTMLElement;
    probe.dataset.place = place;
    probe.style.position = "absolute";
    probe.style.inset = "auto";
    probe.style.width = "max-content";
    probe.style.height = "max-content";
    probe.style.maxWidth = "none";
    probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none";
    document.body.appendChild(probe);
    const box = probe.getBoundingClientRect();
    probe.remove();
    return { width: box.width, height: box.height };
}

/* Whether the column is set along the bottom.

   It is, where the plate has no narrower drawing to leave a band, where the band is shorter than the column is wide,
   or where the column is taller than the plate. */

export function bandFolds(matter: HTMLElement, panel: HTMLElement, place: SidePlace): boolean {
    const anchor = drawing(matter, panel);
    if (!anchor) return true;
    const gap = band(matter, anchor, place);
    const room = columnRoom(matter, panel);
    const column = columnSize(panel, place);
    return column.width > gap + 0.5 || column.height > room + 0.5;
}
