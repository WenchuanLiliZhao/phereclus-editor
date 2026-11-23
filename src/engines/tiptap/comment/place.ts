/**
 * The places of the notes beside the reading.
 * A later note moves down until it is clear of the one above. A chosen note
 * returns to its line, and the notes around it move clear. Nothing is drawn here.
 */

export type CommentPlaceItem = {
  key: string;
  ideal: number;
  height: number;
  group: string;
  depth: number;
  index: number;
};

export type CommentGaps = {
  same: number;
  different: number;
};

type Mutable = CommentPlaceItem & { top: number };

function pairGap(left: { group: string }, right: { group: string }, gaps: CommentGaps): number {
  return left.group === right.group ? gaps.same : gaps.different;
}

/* The packing.

   A later note moves down until its box is clear of the one above. Notes of one
   block keep a smaller room than notes of different blocks. */

function pack(items: Mutable[], gaps: CommentGaps) {
  let bottom = Number.NEGATIVE_INFINITY;
  let previous: Mutable | null = null;
  for (const item of items) {
    const gap = previous ? pairGap(previous, item, gaps) : 0;
    const floor = Math.max(0, bottom + gap);
    item.top = Math.max(item.ideal, floor);
    bottom = item.top + item.height;
    previous = item;
  }
}

/* A chosen note.

   That note returns to its line. Notes that would then cover it move clear.
   A note that would stand above the column is brought back with the rest.
   Every later note is packed again from the chosen note, so a follower whose
   line lies inside the chosen note stands just after it. */

function placeSelected(items: Mutable[], gaps: CommentGaps, key: string) {
  pack(items, gaps);
  const index = items.findIndex((item) => item.key === key);
  const selected = items[index];
  if (!selected) return;
  selected.top = selected.ideal;
  let limit = selected.top;
  for (let above = index - 1; above >= 0; above -= 1) {
    const item = items[above];
    const below = items[above + 1];
    if (!item || !below) break;
    const gap = pairGap(item, below, gaps);
    if (item.top + item.height + gap <= limit + 0.5) break;
    item.top = limit - gap - item.height;
    limit = item.top;
  }
  let shift = 0;
  for (const item of items) {
    if (item.top < shift) shift = item.top;
  }
  if (shift < 0) {
    for (const item of items) item.top -= shift;
  }
  let previous = selected;
  for (let below = index + 1; below < items.length; below += 1) {
    const item = items[below];
    if (!item) continue;
    const gap = pairGap(previous, item, gaps);
    item.top = Math.max(item.ideal, previous.top + previous.height + gap);
    previous = item;
  }
}

/**
 * Places the notes.
 * They are ordered by the line, then by the block's depth, outer block first,
 * then by the comment's index. `chosenKey` returns that note to its line.
 */
export function placeComments(
  items: readonly CommentPlaceItem[],
  gaps: CommentGaps,
  chosenKey: string | null,
): { key: string; top: number }[] {
  const ordered: Mutable[] = items.map((item) => ({ ...item, top: 0 }));
  ordered.sort((left, right) => left.ideal - right.ideal || left.depth - right.depth || left.index - right.index);
  if (chosenKey === null) pack(ordered, gaps);
  else placeSelected(ordered, gaps, chosenKey);
  return ordered.map((item) => ({ key: item.key, top: item.top }));
}
