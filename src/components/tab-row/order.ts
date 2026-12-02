/* The place a dragged tab takes.

   `centers` are the horizontal centres of the tabs, in the order the row shows them.
   The centre of the dragged tab is left out of the count.
   The pointer has passed a tab when it stands to the right of that tab's centre.
   The count of those tabs is the index the dragged tab takes when the pointer is released. */

export function tabDropIndex(from: number, centers: readonly number[], clientX: number): number {
    let to = 0;
    for (let index = 0; index < centers.length; index++) {
        if (index === from) continue;
        const center = centers[index];
        if (center !== undefined && clientX > center) to += 1;
    }
    return to;
}
