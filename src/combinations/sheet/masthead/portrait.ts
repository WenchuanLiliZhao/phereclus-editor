/* Portrait.

   The portrait of a byline follows the lines it stands beside. Its flat height is the span it follows: in a byline
   set in a row, the leading of the name, about the middle of its capitals; in a byline stacked over its record, the
   run from the cap line of the name to the first baseline of the record. A byline with no record takes the span of a
   row. The disc overshoots that span by the share the stylesheet writes, which is not read here. The lines are the
   anchor: where their ink stands is the face's, so it is read here, and the portrait is placed from that reading, as
   is the room from the portrait to the first letter of the name.
   The lines do not read the portrait. The case is on the Rank page of the guide. */

import { baseline, capHeight, leadingBearing } from "./line";

/* The placing of the portrait.

   The middle of the span and its height, in the lengths of the byline, so a byline drawn larger is placed as it is drawn;
   and how far the ink of the name begins inside its box, so the room beside the portrait is set to that ink. */

export function writePortrait(byline: HTMLElement, name: HTMLElement, record: HTMLElement | null) {
    const box = byline.getBoundingClientRect();
    if (!byline.offsetHeight) return;
    const zoom = box.height / byline.offsetHeight;
    const cap = capHeight(name);
    const nameBase = (baseline(name, "first") - box.top) / zoom;
    let middle = nameBase - cap / 2;
    let span = Number.parseFloat(getComputedStyle(name).lineHeight);
    if (record && byline.dataset.arrangement === "stack") {
        const top = nameBase - cap;
        const foot = (baseline(record, "first") - box.top) / zoom;
        middle = (top + foot) / 2;
        span = foot - top;
    }
    const round = (value: number) => Math.round(value * 100) / 100;
    const values = { "--portrait-middle": round(middle), "--portrait-span": round(span), "--portrait-bearing": round(leadingBearing(name)) };
    for (const [property, value] of Object.entries(values)) {
        const current = Number.parseFloat(byline.style.getPropertyValue(property));
        if (!Number.isFinite(current) || Math.abs(current - value) > 0.05) byline.style.setProperty(property, `${value}px`);
    }
}
