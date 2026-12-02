/* Directory.

   A nested list whose rows are carried by the pointer to any depth.
   The list does not draw a disclosure. The matter of a row does.
   Between rows, a line marks the place, and the line steps in and out with the pointer
   as far as the surrounding rows allow.
   On a row, that row is marked, and the carried row becomes its first child.
   A row that holds rows carries them with it, and it cannot be placed inside itself.
   The list is given again when the pointer releases the row on a place.
   It is left unchanged when the pointer releases it elsewhere, or when Escape is pressed. */

import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type PointerEvent as ReactPointerEvent,
    type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ListRowContext } from "../list-row";
import { carriedIds, flatten, moveItem, placement } from "./place";
import styles from "./s.module.scss";

/* A row.

   The id is unique in the list. The matter may be anything.
   A row may hold rows, and the holding has no bound on its depth.
   `current` marks the row as the open page. The list draws that mark, and it does not decide which row is open. */

export type DirectoryItem = {
    id: string;
    content: ReactNode;
    children?: readonly DirectoryItem[];
    current?: boolean;
};

/* What the list is given.

   `items` is the list. With `onItemsChange`, the caller keeps the list; without it, the list keeps its own,
   beginning from `items`.
   `collapsed` is the ids of the rows that are closed. With `onCollapsedChange`, the caller keeps that set;
   without it, the list keeps its own, and every row starts open.
   `label` names the list for assistive technology, and it is not drawn. */

export type DirectoryProps = {
    items: readonly DirectoryItem[];
    onItemsChange?: (items: readonly DirectoryItem[]) => void;
    collapsed?: ReadonlySet<string>;
    onCollapsedChange?: (collapsed: ReadonlySet<string>) => void;
    label?: string;
};

/* A drop, with the guide's place read from the row it meets. */

type Drop =
    | { kind: "line"; parentId: string | null; index: number; depth: number; top: number }
    | { kind: "inside"; parentId: string };

/* The drag as it is drawn. */

type Drag = {
    id: string;
    x: number;
    y: number;
    pad: number;
    indent: number;
    drop: Drop | null;
};

/* The inset and the step of a depth, read from the list.

   They are read from the list because the step is a value of the scale, resolved where the list is drawn. */

function readLength(root: HTMLElement, name: string): number {
    const probe = document.createElement("div");
    probe.style.position = "absolute";
    probe.style.width = `var(${name})`;
    probe.style.height = "0";
    probe.style.pointerEvents = "none";
    root.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
}

/* The guide's offset, read from the row the line meets.

   The offset is the row's place in the list, so a transformed ancestor does not move the guide off the row. */

function edgeTop(root: HTMLElement, id: string, edge: "above" | "below"): number | null {
    const row = root.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
    if (!row) return null;
    const rowRect = row.getBoundingClientRect();
    const top = rowRect.top - root.getBoundingClientRect().top + root.scrollTop;
    return edge === "above" ? top : top + rowRect.height;
}

/* The row of an id. */

function findItem(items: readonly DirectoryItem[], id: string): DirectoryItem | null {
    for (const item of items) {
        if (item.id === id) return item;
        if (item.children?.length) {
            const found = findItem(item.children, id);
            if (found) return found;
        }
    }
    return null;
}

/* The place under the pointer, or none when the pointer is off the list.

   The ends of a row are the gaps beside it, and the middle is the row.
   A pointer in the seam between two row boxes belongs to the nearer row.
   The upper part of that seam is the gap after the upper row, and the lower part is the gap before the lower row.
   The carried row is the gap it leaves, so the pointer on it still chooses a depth.
   Past the last row, within the height of that row, the place is the gap after it. */

function dropAt(
    root: HTMLElement,
    items: readonly DirectoryItem[],
    collapsed: ReadonlySet<string>,
    activeId: string,
    clientX: number,
    clientY: number,
    pad: number,
    indent: number,
): Drop | null {
    const skip = carriedIds(items, activeId);
    const flat = flatten(items, collapsed, skip);
    const rows = [...root.querySelectorAll<HTMLElement>("[data-row]")].filter((row) => !skip.has(row.dataset.row ?? ""));
    if (rows.length === 0 || flat.length === 0) return null;

    let target: HTMLElement | null = null;
    let zone: "above" | "below" | "inside" = "inside";
    for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (clientY < rect.top || clientY > rect.bottom) continue;
        const band = rect.height / 4;
        const offset = clientY - rect.top;
        if (offset < band) zone = "above";
        else if (offset > rect.height - band) zone = "below";
        else zone = "inside";
        target = row;
        break;
    }

    if (!target) {
        const source = root.querySelector<HTMLElement>(`[data-row="${CSS.escape(activeId)}"]`);
        if (source) {
            const sourceRect = source.getBoundingClientRect();
            if (clientY >= sourceRect.top && clientY <= sourceRect.bottom) {
                const next = rows.find((candidate) => candidate.getBoundingClientRect().top >= sourceRect.bottom - 1);
                const previous = [...rows].reverse().find((candidate) => candidate.getBoundingClientRect().bottom <= sourceRect.top + 1);
                if (next) {
                    target = next;
                    zone = "above";
                } else if (previous) {
                    target = previous;
                    zone = "below";
                }
            }
        }
    }

    if (!target) {
        for (let index = 0; index < rows.length - 1; index++) {
            const upper = rows[index];
            const lower = rows[index + 1];
            if (!upper || !lower) continue;
            const upperRect = upper.getBoundingClientRect();
            const lowerRect = lower.getBoundingClientRect();
            if (clientY <= upperRect.bottom || clientY >= lowerRect.top) continue;
            const middle = (upperRect.bottom + lowerRect.top) / 2;
            if (clientY <= middle) {
                target = upper;
                zone = "below";
            } else {
                target = lower;
                zone = "above";
            }
            break;
        }
    }

    if (!target) {
        const last = rows[rows.length - 1];
        const first = rows[0];
        if (!last || !first) return null;
        const lastRect = last.getBoundingClientRect();
        const firstRect = first.getBoundingClientRect();
        const listRect = root.getBoundingClientRect();
        const across = clientX >= listRect.left && clientX <= listRect.right;
        if (across && clientY > lastRect.bottom && clientY <= lastRect.bottom + lastRect.height) {
            target = last;
            zone = "below";
        } else if (across && clientY < firstRect.top && clientY >= firstRect.top - firstRect.height) {
            target = first;
            zone = "above";
        } else {
            return null;
        }
    }

    if (!target) return null;
    const id = target.dataset.row;
    if (!id) return null;
    const placed = placement(flat, id, zone, clientX, root.getBoundingClientRect().left, pad, indent);
    if (!placed) return null;
    if (placed.kind === "inside") return { kind: "inside", parentId: placed.parentId };
    const top = edgeTop(root, placed.edgeId, placed.edge);
    if (top === null) return null;
    return { kind: "line", parentId: placed.parentId, index: placed.index, depth: placed.depth, top };
}

/* Whether two drops are the same place. */

function sameDrop(a: Drop | null, b: Drop | null): boolean {
    if (a === b) return true;
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === "inside" && b.kind === "inside") return a.parentId === b.parentId;
    if (a.kind === "line" && b.kind === "line") {
        return a.parentId === b.parentId && a.index === b.index && a.depth === b.depth && a.top === b.top;
    }
    return false;
}

/* The list. */

export function Directory({ items, onItemsChange, collapsed: collapsedProp, onCollapsedChange, label = "Directory" }: DirectoryProps) {
    const [own, setOwn] = useState(items);
    const list = onItemsChange ? items : own;
    const [ownCollapsed, setOwnCollapsed] = useState<ReadonlySet<string>>(() => new Set());
    const collapsed = onCollapsedChange !== undefined ? (collapsedProp ?? ownCollapsed) : ownCollapsed;
    const [drag, setDrag] = useState<Drag | null>(null);

    const rootRef = useRef<HTMLDivElement>(null);
    const listRef = useRef(list);
    const collapsedRef = useRef(collapsed);
    const dragIdRef = useRef<string | null>(null);
    const dropRef = useRef<Drop | null>(null);
    const pointerRef = useRef({ x: 0, y: 0, pad: 0, indent: 0 });
    const endRef = useRef<(() => void) | null>(null);

    useLayoutEffect(() => {
        listRef.current = list;
        collapsedRef.current = collapsed;
    }, [list, collapsed]);

    const commit = (next: readonly DirectoryItem[]) => {
        if (next === listRef.current) return;
        if (onItemsChange) onItemsChange(next);
        else setOwn(next);
    };

    const updateCollapsed = (update: (closed: ReadonlySet<string>) => ReadonlySet<string>) => {
        const next = update(collapsedRef.current);
        if (next === collapsedRef.current) return;
        collapsedRef.current = next;
        if (onCollapsedChange) onCollapsedChange(next);
        else setOwnCollapsed(next);
    };

    useEffect(() => () => endRef.current?.(), []);

    useLayoutEffect(() => {
        const id = dragIdRef.current;
        const root = rootRef.current;
        if (!id || !root) return;
        const { x, y, pad, indent } = pointerRef.current;
        const drop = dropAt(root, listRef.current, collapsedRef.current, id, x, y, pad, indent);
        dropRef.current = drop;
        setDrag((current) => {
            if (!current || current.id !== id || sameDrop(current.drop, drop)) return current;
            return { ...current, drop };
        });
    }, [collapsed, drag?.id]);

    const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        const hit = event.target;
        if (hit instanceof Element && hit.closest("input, textarea, [contenteditable='true'], [data-press-only]")) return;
        const row = hit instanceof Element ? hit.closest<HTMLElement>("[data-row]") : null;
        const id = row?.dataset.row;
        const root = rootRef.current;
        if (!id || !root) return;

        const pointerId = event.pointerId;
        const startX = event.clientX;
        const startY = event.clientY;
        let started = false;
        let ended = false;
        let resting: string | null = null;
        let timer = 0;

        const clearRest = () => {
            window.clearTimeout(timer);
            resting = null;
        };

        const finish = (apply: boolean) => {
            if (ended) return;
            ended = true;
            if (started) {
                window.addEventListener(
                    "click",
                    (clickEvent) => {
                        clickEvent.preventDefault();
                        clickEvent.stopPropagation();
                    },
                    { capture: true, once: true },
                );
            }
            endRef.current = null;
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            window.removeEventListener("keydown", onKey);
            clearRest();
            document.documentElement.style.cursor = "";
            const current = dragIdRef.current;
            const drop = dropRef.current;
            dragIdRef.current = null;
            dropRef.current = null;
            setDrag(null);
            if (!apply || !current || !drop) return;
            const index = drop.kind === "inside" ? 0 : drop.index;
            commit(moveItem(listRef.current, current, drop.parentId, index));
            if (drop.kind !== "inside") return;
            const parentId = drop.parentId;
            updateCollapsed((closed) => {
                if (!closed.has(parentId)) return closed;
                const open = new Set(closed);
                open.delete(parentId);
                return open;
            });
        };

        const onKey = (keyEvent: KeyboardEvent) => {
            if (keyEvent.key === "Escape") finish(false);
        };

        const onUp = (upEvent: PointerEvent) => {
            if (upEvent.pointerId !== pointerId) return;
            finish(started);
        };

        const onMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId || ended) return;
            if (!started) {
                const dx = moveEvent.clientX - startX;
                const dy = moveEvent.clientY - startY;
                if (dx * dx + dy * dy < 16) return;
                started = true;
                dragIdRef.current = id;
                pointerRef.current.pad = readLength(root, "--pad");
                pointerRef.current.indent = readLength(root, "--indent");
                document.documentElement.style.cursor = "grabbing";
            }
            moveEvent.preventDefault();
            pointerRef.current.x = moveEvent.clientX;
            pointerRef.current.y = moveEvent.clientY;
            const { pad, indent } = pointerRef.current;
            const drop = dropAt(root, listRef.current, collapsedRef.current, id, moveEvent.clientX, moveEvent.clientY, pad, indent);
            dropRef.current = drop;
            setDrag((current) => {
                if (
                    current &&
                    current.x === moveEvent.clientX &&
                    current.y === moveEvent.clientY &&
                    current.pad === pad &&
                    current.indent === indent &&
                    sameDrop(current.drop, drop)
                ) {
                    return current;
                }
                return { id, x: moveEvent.clientX, y: moveEvent.clientY, pad, indent, drop };
            });

            const parentId = drop?.kind === "inside" ? drop.parentId : null;
            if (parentId === resting) return;
            clearRest();
            resting = parentId;
            if (!parentId || !collapsedRef.current.has(parentId)) return;
            timer = window.setTimeout(() => {
                updateCollapsed((closed) => {
                    if (!closed.has(parentId)) return closed;
                    const open = new Set(closed);
                    open.delete(parentId);
                    return open;
                });
            }, 700);
        };

        endRef.current = () => finish(false);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        window.addEventListener("keydown", onKey);
    };

    const toggle = (id: string) => {
        updateCollapsed((closed) => {
            const next = new Set(closed);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const preview = drag ? findItem(list, drag.id) : null;

    return (
        <div
            ref={rootRef}
            className={styles.list}
            role="tree"
            aria-label={label}
            data-isolated=""
            data-dragging={drag ? "true" : undefined}
            onPointerDown={onPointerDown}
        >
            {list.map((item) => (
                <Branch
                    key={item.id}
                    item={item}
                    depth={0}
                    collapsed={collapsed}
                    dragId={drag?.id ?? null}
                    drop={drag?.drop ?? null}
                    onToggle={toggle}
                />
            ))}
            {drag?.drop?.kind === "line" ? (
                <div
                    className={styles.line}
                    style={{ top: drag.drop.top, left: drag.pad + drag.drop.depth * drag.indent }}
                />
            ) : null}
            {drag && preview
                ? createPortal(
                      <div className={styles.preview} data-isolated="" style={{ left: drag.x + 12, top: drag.y + 16 }}>
                          <ListRowContext.Provider
                              value={{
                                  depth: 0,
                                  hasChildren: (preview.children?.length ?? 0) > 0,
                                  expanded: (preview.children?.length ?? 0) > 0 && !collapsed.has(preview.id),
                                  toggle: () => toggle(preview.id),
                                  preview: true,
                              }}
                          >
                              {preview.content}
                          </ListRowContext.Provider>
                      </div>,
                      document.body,
                  )
                : null}
        </div>
    );
}

/* One row, and the rows it shows.

   The row is the box the pointer carries. The matter of the row draws its own disclosure,
   and the list tells that matter whether the row holds rows and whether a drag is showing it. */

function Branch({
    item,
    depth,
    collapsed,
    dragId,
    drop,
    onToggle,
}: {
    item: DirectoryItem;
    depth: number;
    collapsed: ReadonlySet<string>;
    dragId: string | null;
    drop: Drop | null;
    onToggle: (id: string) => void;
}) {
    const hasChildren = (item.children?.length ?? 0) > 0;
    const expanded = hasChildren && !collapsed.has(item.id);
    const showChildren = expanded && dragId !== item.id;
    const inside = drop?.kind === "inside" && drop.parentId === item.id;

    return (
        <div role="treeitem" aria-level={depth + 1} aria-expanded={hasChildren ? expanded : undefined}>
            <ListRowContext.Provider
                value={{
                    depth,
                    hasChildren,
                    expanded,
                    toggle: () => onToggle(item.id),
                    preview: false,
                }}
            >
                <div
                    className={styles.row}
                    data-row={item.id}
                    data-depth={depth}
                    data-line=""
                    aria-current={item.current ? "page" : undefined}
                    draggable={false}
                    data-source={dragId === item.id ? "true" : undefined}
                    data-drop={inside ? "inside" : undefined}
                    style={{ "--depth": depth } as CSSProperties}
                >
                    <div className={styles.matter}>{item.content}</div>
                </div>
            </ListRowContext.Provider>
            {showChildren ? (
                <div role="group">
                    {item.children?.map((child) => (
                        <Branch
                            key={child.id}
                            item={child}
                            depth={depth + 1}
                            collapsed={collapsed}
                            dragId={dragId}
                            drop={drop}
                            onToggle={onToggle}
                        />
                    ))}
                </div>
            ) : null}
        </div>
    );
}
