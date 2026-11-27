/* Place.

   Where a carried row lands among the rows that remain.
   The list is read flat, at the depth of each open row, and the carried row is left out of that reading,
   together with the rows it holds.
   A gap allows only the depths that keep the rows after it attached to their parents.
   The pointer's horizontal place chooses one of those depths.
   The pointer on a row makes that row the parent, and the carried row its first child. */

/* A row in a tree.

   The id is the row. The children are the rows it holds. */

type Tree<T> = {
    id: string;
    children?: readonly T[];
};

/* One open row, in the order the list shows it. */

export type FlatRow = {
    id: string;
    parentId: string | null;
    depth: number;
};

/* Which part of a row the pointer is on.

   The ends are the gaps beside the row. The middle is the row itself. */

export type Zone = "above" | "below" | "inside";

/* The place the carried row will take.

   A line names a gap and the depth of that gap.
   An inside place names the row that receives the carried row. */

export type Placement =
    | {
          kind: "line";
          parentId: string | null;
          index: number;
          depth: number;
          edgeId: string;
          edge: "above" | "below";
      }
    | {
          kind: "inside";
          parentId: string;
      };

/* The carried row, and every row it holds. */

export function carriedIds<T extends Tree<T>>(items: readonly T[], id: string): Set<string> {
    const ids = new Set<string>([id]);
    const node = findNode(items, id);
    if (!node) return ids;
    const walk = (item: T) => {
        for (const child of item.children ?? []) {
            ids.add(child.id);
            walk(child);
        }
    };
    walk(node);
    return ids;
}

/* The open rows, with a set of rows left out.

   A closed row keeps its own place and does not show the rows it holds. */

export function flatten<T extends Tree<T>>(
    items: readonly T[],
    collapsed: ReadonlySet<string>,
    skip: ReadonlySet<string>,
): FlatRow[] {
    const rows: FlatRow[] = [];
    const walk = (nodes: readonly T[], parentId: string | null, depth: number) => {
        for (const node of nodes) {
            if (skip.has(node.id)) continue;
            rows.push({ id: node.id, parentId, depth });
            if (collapsed.has(node.id)) continue;
            if (node.children?.length) walk(node.children, node.id, depth + 1);
        }
    };
    walk(items, null, 0);
    return rows;
}

/* The place under the pointer.

   `origin` is the left of the list. `pad` is where depth zero begins, and `indent` is one step of depth.
   The depth is the nearest step to the pointer, held inside the depths the gap allows. */

export function placement(
    flat: readonly FlatRow[],
    targetId: string,
    zone: Zone,
    pointerX: number,
    origin: number,
    pad: number,
    indent: number,
): Placement | null {
    const at = flat.findIndex((row) => row.id === targetId);
    if (at < 0) return null;
    if (zone === "inside") return { kind: "inside", parentId: targetId };

    const gap = zone === "above" ? at : at + 1;
    const prev = gap > 0 ? flat[gap - 1] : undefined;
    const next = gap < flat.length ? flat[gap] : undefined;
    const max = prev ? prev.depth + 1 : 0;
    const min = next ? next.depth : 0;
    const raw = indent > 0 ? Math.round((pointerX - origin - pad) / indent) : min;
    const depth = Math.min(Math.max(raw, min), Math.max(min, max));
    const parentId = parentAt(flat, gap, depth);
    if (depth > 0 && parentId === null) return null;
    return {
        kind: "line",
        parentId,
        index: indexAt(flat, gap, depth),
        depth,
        edgeId: targetId,
        edge: zone,
    };
}

/* The list with one row carried to a new place.

   The rows that row holds move with it.
   The same place returns the same list.
   A place inside the carried row is refused, and the list is left as it was. */

export function moveItem<T extends Tree<T>>(
    items: readonly T[],
    activeId: string,
    parentId: string | null,
    index: number,
): readonly T[] {
    const current = locate(items, activeId);
    if (!current) return items;
    if (current.parentId === parentId && current.index === index) return items;
    const removed = remove(items, activeId);
    if (!removed) return items;
    if (parentId !== null && contains(removed.node, parentId)) return items;
    return insert(removed.items, parentId, index, removed.node);
}

/* The parent a row at this depth would take, read from the rows before the gap. */

function parentAt(flat: readonly FlatRow[], gap: number, depth: number): string | null {
    if (depth <= 0) return null;
    for (let i = gap - 1; i >= 0; i--) {
        const row = flat[i];
        if (!row) continue;
        if (row.depth === depth - 1) return row.id;
        if (row.depth < depth - 1) return null;
    }
    return null;
}

/* How many siblings already stand at this depth before the gap. */

function indexAt(flat: readonly FlatRow[], gap: number, depth: number): number {
    let count = 0;
    for (let i = gap - 1; i >= 0; i--) {
        const row = flat[i];
        if (!row) continue;
        if (row.depth < depth) break;
        if (row.depth === depth) count += 1;
    }
    return count;
}

/* The row of an id, wherever it stands. */

function findNode<T extends Tree<T>>(items: readonly T[], id: string): T | null {
    for (const item of items) {
        if (item.id === id) return item;
        if (item.children?.length) {
            const found = findNode(item.children, id);
            if (found) return found;
        }
    }
    return null;
}

/* Where a row stands now, among the rows its parent holds. */

function locate<T extends Tree<T>>(
    items: readonly T[],
    id: string,
    parentId: string | null = null,
): { parentId: string | null; index: number } | null {
    for (let index = 0; index < items.length; index++) {
        const item = items[index];
        if (!item) continue;
        if (item.id === id) return { parentId, index };
        if (item.children?.length) {
            const found = locate(item.children, id, item.id);
            if (found) return found;
        }
    }
    return null;
}

/* The list with one row taken out, and that row. */

function remove<T extends Tree<T>>(items: readonly T[], id: string): { items: readonly T[]; node: T } | null {
    const index = items.findIndex((item) => item.id === id);
    if (index !== -1) {
        const node = items[index];
        if (!node) return null;
        return { node, items: [...items.slice(0, index), ...items.slice(index + 1)] };
    }
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item?.children?.length) continue;
        const found = remove(item.children, id);
        if (!found) continue;
        const next = items.slice();
        next[i] = { ...item, children: found.items };
        return { node: found.node, items: next };
    }
    return null;
}

/* The list with a row put back at a place. */

function insert<T extends Tree<T>>(items: readonly T[], parentId: string | null, index: number, node: T): readonly T[] {
    if (parentId === null) {
        const next = items.slice();
        next.splice(Math.min(Math.max(index, 0), next.length), 0, node);
        return next;
    }
    let changed = false;
    const next = items.map((item) => {
        if (item.id === parentId) {
            changed = true;
            const children = [...(item.children ?? [])];
            children.splice(Math.min(Math.max(index, 0), children.length), 0, node);
            return { ...item, children };
        }
        if (!item.children?.length) return item;
        const children = insert(item.children, parentId, index, node);
        if (children === item.children) return item;
        changed = true;
        return { ...item, children };
    });
    return changed ? next : items;
}

/* Whether an id stands in a row or in the rows it holds. */

function contains<T extends Tree<T>>(node: T, id: string): boolean {
    if (node.id === id) return true;
    return (node.children ?? []).some((child) => contains(child, id));
}
