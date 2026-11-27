/* Dropdown.

   A menu opened from a trigger the caller gives.
   The rows take a size of the controls, so a row of one size stands at the height of that size.
   A row is the box. The matter inside it may be anything, and it begins at the inset of the size,
   so the ink of the rows begins together.
   Items may stand in one list or in groups. A group may name itself.
   The panel opens under the trigger, and above it when the room below is the smaller.
   It meets the start of the trigger, or the end.
   It may open at a point the caller gives. The start corner then sits on that point,
   and the panel flips and clamps as it does from a trigger.
   It closes when a choice is taken, when Escape is pressed, and when the pointer presses outside it. */

import {
    cloneElement,
    isValidElement,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
    type ReactElement,
    type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { defaultControlSize, type ControlSize } from "../../style/control";
import { Icon } from "../icon";
import styles from "./s.module.scss";

/* An item.

   A choice in the menu. The label may be any matter: a word, a mark, or both.
   The row is the box. The matter stands inside it, after the inset of the size,
   so the ink of every row begins at that inset, as Place sets out.
   A selected item is the one in force, and it is marked with a check at the end of the row.
   A menu of actions selects none. A disabled item is not taken. */

export type DropdownItem = {
    key: string;
    label: ReactNode;
    disabled?: boolean;
    selected?: boolean;
    onSelect?: () => void;
};

/* A group.

   A run of items under one name. The name is not a choice. A group without a name is only a run. */

export type DropdownGroup = {
    key: string;
    label?: ReactNode;
    items: readonly DropdownItem[];
};

/* One entry of the menu, an item or a group of them. */

export type DropdownEntry = DropdownItem | DropdownGroup;

/* The edge of the trigger that the panel meets. */

export type DropdownAlign = "start" | "end";

/* What the menu is given.

   The trigger is one element, and the menu gives it the marks of a menu button.
   A node that is not an element is drawn as a button.
   `open` makes the menu controlled. Without it, the menu keeps its own open state, beginning at `defaultOpen`.
   `at` places the panel on a point the caller gives. Without a point, the panel opens from the trigger.
   `onActiveChange` is told the key of the row the keys or the pointer are on, and null when none is. */

export type DropdownProps = {
    trigger: ReactNode;
    items: readonly DropdownEntry[];
    size?: ControlSize;
    align?: DropdownAlign;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    onActiveChange?: (key: string | null) => void;
    head?: ReactNode;
    at?: { x: number; y: number } | null;
};

/* A group, told from an item by the list it holds. */

function isGroup(entry: DropdownEntry): entry is DropdownGroup {
    return "items" in entry;
}

/* The rows.

   Groups stay groups, and items that stand loose are gathered into a group with no name,
   so a rule falls only between groups. */

type Row = DropdownItem & { index: number; id: string; token: string };

type Block = {
    key: string;
    label?: ReactNode;
    labelId: string;
    rows: Row[];
};

function blocksOf(entries: readonly DropdownEntry[], menuId: string): Block[] {
    const blocks: Block[] = [];
    let loose: DropdownItem[] = [];
    let count = 0;

    const flush = () => {
        if (loose.length === 0) return;
        const blockKey = `loose-${blocks.length}`;
        const rows = loose.map((item) => {
            const row = { ...item, index: count, id: `${menuId}-item-${count}`, token: `${blockKey}:${item.key}` };
            count += 1;
            return row;
        });
        loose = [];
        blocks.push({ key: `${menuId}-loose-${blocks.length}`, labelId: `${menuId}-label-${blocks.length}`, rows });
    };

    for (const entry of entries) {
        if (!isGroup(entry)) {
            loose.push(entry);
            continue;
        }
        flush();
        const rows = entry.items.map((item) => {
            const row = { ...item, index: count, id: `${menuId}-item-${count}`, token: `${entry.key}:${item.key}` };
            count += 1;
            return row;
        });
        blocks.push({
            key: entry.key,
            label: entry.label,
            labelId: `${menuId}-label-${entry.key}`,
            rows,
        });
    }
    flush();
    return blocks;
}

function rowsOf(blocks: readonly Block[]): Row[] {
    return blocks.flatMap((block) => block.rows);
}

/* The row the keys are on.

   No token is no row. The search at the head holds the caret until an arrow,
   the pointer, or the letters of a row land on one.
   Enter in that search takes a row only once the field has text.
   The caret stays in the search. While it does, the first row that can be taken
   is lit, including when a longer query makes another row the first.
   An empty search does not take one.
   The token is the group's key and the row's key, so a shorter list does not
   light a different row that inherited the old place. */

const none = null;

/* The next row the keys may land on.

   A disabled row is passed over. The walk wraps. From no row, or from a row the
   list no longer holds, the walk begins at an end. */

function stepTo(rows: readonly Row[], from: string | null, direction: 1 | -1): string | null {
    if (rows.length === 0) return none;
    const start = from == null ? -1 : rows.findIndex((row) => row.token === from);
    if (start < 0) return endRow(rows, direction === -1);
    for (let step = 1; step <= rows.length; step += 1) {
        const index = (start + direction * step + rows.length * step) % rows.length;
        const row = rows[index];
        if (row && !row.disabled) return row.token;
    }
    return from;
}

function endRow(rows: readonly Row[], last: boolean): string | null {
    const order = last ? [...rows].reverse() : rows;
    return order.find((row) => !row.disabled)?.token ?? none;
}

/* The row the keys land on when the menu is opened by them.

   The choice in force, when there is one that can be taken; else the first row, or the last. */

function openingRow(rows: readonly Row[], last: boolean): string | null {
    const chosen = rows.find((row) => row.selected && !row.disabled);
    return chosen ? chosen.token : endRow(rows, last);
}

/* The region the trigger stands in.

   The panel is drawn on the body, so it takes the class of that region and the names that go with it. */

function regionOf(node: HTMLElement | null): string {
    const region = node?.closest(".red, .dark, .light");
    if (!region) return "";
    if (region.classList.contains("red")) return "red";
    if (region.classList.contains("dark")) return "dark";
    return "light";
}

/* The props the trigger already carries, so the menu can call them and then its own. */

type TriggerProps = {
    id?: string;
    onClick?: (event: MouseEvent<HTMLElement>) => void;
    onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
};

/* The menu. */

export function Dropdown({
    trigger,
    items,
    size = defaultControlSize,
    align = "start",
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onActiveChange,
    head,
    at = null,
}: DropdownProps) {
    const menuId = useId();
    const triggerId = useId();
    const anchorRef = useRef<HTMLSpanElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const typed = useRef("");
    const typedTimer = useRef(0);
    const wasOpen = useRef(false);
    const byPointer = useRef(false);
    const armFocus = useRef(false);
    const [uncontrolled, setUncontrolled] = useState(defaultOpen);
    const [active, setActive] = useState<string | null>(none);
    const open = openProp ?? uncontrolled;

    const blocks = blocksOf(items, menuId);
    const rows = rowsOf(blocks);
    const radio = rows.some((row) => row.selected);
    const activeRow = rows.find((row) => row.token === active) ?? null;
    const listed = rows.map((row) => row.token).join("\n");
    const tellActive = useRef(onActiveChange);
    tellActive.current = onActiveChange;
    const activeKey = open && activeRow && !activeRow.disabled ? activeRow.key : null;

    useEffect(() => {
        tellActive.current?.(activeKey);
    }, [activeKey]);

    useLayoutEffect(() => {
        if (!open) return;
        const field = panelRef.current?.querySelector("input");
        if (!(field instanceof HTMLInputElement)) return;
        const query = field.value.trim();
        const enabled = rows.filter((row) => !row.disabled);
        if (query === "") {
            if (document.activeElement === field) setActive((current) => (current == null ? current : none));
            return;
        }
        setActive((current) => {
            const first = enabled[0]?.token ?? none;
            const fieldHolds = document.activeElement === field;
            if (!fieldHolds && current && enabled.some((row) => row.token === current)) return current;
            return first;
        });
    }, [open, listed]);

    const setOpen = (next: boolean) => {
        if (openProp === undefined) setUncontrolled(next);
        onOpenChange?.(next);
    };

    const openMenu = (focus: "first" | "last" | "none") => {
        setActive(focus === "none" || head ? none : openingRow(rows, focus === "last"));
        setOpen(true);
    };

    const focusTrigger = () => {
        const node = anchorRef.current?.querySelector<HTMLElement>("button, a, [href], input, [tabindex]");
        node?.focus();
    };

    const choose = (row: Row) => {
        if (row.disabled) return;
        row.onSelect?.();
        setOpen(false);
        focusTrigger();
    };

    useEffect(() => {
        if (!open) {
            wasOpen.current = false;
            return;
        }
        const panel = panelRef.current;
        if (!wasOpen.current) {
            wasOpen.current = true;
            const field = panel?.querySelector<HTMLElement>("input");
            if (field) {
                field.focus();
                return;
            }
        }
        const pointed = byPointer.current;
        byPointer.current = false;
        const fieldHolds =
            document.activeElement instanceof HTMLInputElement && Boolean(panel?.contains(document.activeElement));
        if (!armFocus.current && (pointed || fieldHolds)) return;
        armFocus.current = false;
        if (!activeRow) {
            if (!panel?.contains(document.activeElement)) panel?.focus();
            return;
        }
        panel?.querySelector<HTMLElement>(`[data-index="${activeRow.index}"]`)?.focus();
    }, [open, active, activeRow?.index]);

    useEffect(() => {
        if (!open) return;
        const onPointer = (event: PointerEvent) => {
            const target = event.target;
            if (!(target instanceof Node)) return;
            if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
            if (openProp === undefined) setUncontrolled(false);
            onOpenChange?.(false);
        };
        document.addEventListener("pointerdown", onPointer);
        return () => document.removeEventListener("pointerdown", onPointer);
    }, [open, openProp, onOpenChange]);

    useLayoutEffect(() => {
        if (!open) return;
        const anchor = anchorRef.current;
        const panel = panelRef.current;
        if (!anchor || !panel) return;

        const place = () => {
            const gap = Number.parseFloat(getComputedStyle(anchor).getPropertyValue("--sp-1")) || 4;
            const margin = gap * 2;
            const scroll = panel.querySelector("[data-scroll]");
            if (!(scroll instanceof HTMLElement)) return;

            const point = at;
            let belowRoom: number;
            let aboveRoom: number;
            let minWidth: string;
            let topOf: (height: number, below: boolean) => number;
            let preferredOf: (width: number) => number;
            if (point) {
                belowRoom = window.innerHeight - point.y - margin;
                aboveRoom = point.y - margin;
                minWidth = "";
                topOf = (height, below) => (below ? point.y : Math.max(margin, point.y - height));
                preferredOf = () => point.x;
            } else {
                const rect = anchor.getBoundingClientRect();
                belowRoom = window.innerHeight - rect.bottom - gap - margin;
                aboveRoom = rect.top - gap - margin;
                minWidth = `${rect.width}px`;
                topOf = (height, below) => (below ? rect.bottom + gap : Math.max(margin, rect.top - gap - height));
                preferredOf = (width) => (align === "start" ? rect.left : rect.right - width);
            }

            const below = belowRoom >= aboveRoom;
            const room = Math.max(below ? belowRoom : aboveRoom, 0);
            const frame = panel.offsetHeight - panel.clientHeight;
            scroll.style.maxHeight = `${Math.max(room - frame, 0)}px`;
            panel.style.minWidth = minWidth;
            const height = panel.offsetHeight;
            const width = panel.offsetWidth;
            const top = topOf(height, below);
            const preferred = preferredOf(width);
            const left = Math.min(Math.max(margin, preferred), Math.max(margin, window.innerWidth - margin - width));
            panel.style.top = `${top}px`;
            panel.style.left = `${left}px`;
            panel.dataset.placed = "true";
            panel.classList.remove("red", "dark", "light");
            const region = regionOf(anchor);
            if (region) panel.classList.add(region);
        };

        place();
        document.addEventListener("scroll", place, true);
        window.addEventListener("resize", place);
        return () => {
            document.removeEventListener("scroll", place, true);
            window.removeEventListener("resize", place);
            panel.dataset.placed = "false";
        };
    }, [open, align, size, items, at]);

    const onTriggerKey = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openMenu("first");
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            openMenu("last");
        }
    };

    const bound = {
        id: isValidElement<TriggerProps>(trigger) && trigger.props.id ? trigger.props.id : triggerId,
        "aria-haspopup": "menu" as const,
        "aria-expanded": open,
        "aria-controls": open ? menuId : undefined,
        onClick: (event: MouseEvent<HTMLElement>) => {
            if (isValidElement<TriggerProps>(trigger)) trigger.props.onClick?.(event);
            if (!event.defaultPrevented) {
                if (open) setOpen(false);
                else openMenu(event.detail === 0 ? "first" : "none");
            }
        },
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
            if (isValidElement<TriggerProps>(trigger)) trigger.props.onKeyDown?.(event);
            if (!event.defaultPrevented) onTriggerKey(event);
        },
    };

    const triggerNode = isValidElement<TriggerProps>(trigger) ? (
        cloneElement(trigger as ReactElement<TriggerProps>, bound)
    ) : (
        <button type="button" {...bound}>
            {trigger}
        </button>
    );

    const onPanelKey = (event: KeyboardEvent<HTMLDivElement>) => {
        const inField = event.target instanceof HTMLInputElement;
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            focusTrigger();
            return;
        }
        if (inField && event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Enter") return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            armFocus.current = true;
            setActive((current) => stepTo(rows, current, 1));
            return;
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            armFocus.current = true;
            setActive((current) => stepTo(rows, current, -1));
            return;
        }
        if (event.key === "Home") {
            event.preventDefault();
            armFocus.current = true;
            setActive(endRow(rows, false));
            return;
        }
        if (event.key === "End") {
            event.preventDefault();
            armFocus.current = true;
            setActive(endRow(rows, true));
            return;
        }
        if (event.key === "Tab") {
            setOpen(false);
            return;
        }
        if (event.key === "Enter" || event.key === " ") {
            if (inField && event.key === "Enter") {
                const value = event.target instanceof HTMLInputElement ? event.target.value.trim() : "";
                if (value === "") return;
                event.preventDefault();
                const row = activeRow && !activeRow.disabled ? activeRow : rows.find((item) => !item.disabled);
                if (row) choose(row);
                return;
            }
            if (inField) return;
            event.preventDefault();
            if (activeRow && !activeRow.disabled) choose(activeRow);
            return;
        }
        if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
        typed.current = `${typed.current}${event.key.toLowerCase()}`;
        window.clearTimeout(typedTimer.current);
        typedTimer.current = window.setTimeout(() => {
            typed.current = "";
        }, 500);
        const panel = panelRef.current;
        const match = rows.find((row) => {
            if (row.disabled) return false;
            const text = panel?.querySelector(`[data-index="${row.index}"]`)?.textContent?.trim().toLowerCase() ?? "";
            return text.startsWith(typed.current);
        });
        if (match) {
            armFocus.current = true;
            setActive(match.token);
        }
    };

    return (
        <>
            <span className={styles.anchor} ref={anchorRef}>
                {triggerNode}
            </span>
            {open
                ? createPortal(
                      <div
                          ref={panelRef}
                          id={menuId}
                          role="menu"
                          aria-labelledby={bound.id}
                          data-placed="false"
                          tabIndex={-1}
                          className={[styles.panel, styles[size]].join(" ")}
                          onKeyDown={onPanelKey}
                          onMouseLeave={() => {
                              byPointer.current = true;
                              const field = panelRef.current?.querySelector("input");
                              const query = field instanceof HTMLInputElement ? field.value.trim() : "";
                              if (query === "") {
                                  setActive(none);
                                  return;
                              }
                              setActive((current) => {
                                  if (current && rows.some((row) => row.token === current && !row.disabled)) return current;
                                  return rows.find((row) => !row.disabled)?.token ?? none;
                              });
                          }}
                      >
                          <div className={styles.scroll} data-scroll="">
                          {head ? <div className={styles.head}>{head}</div> : null}
                          {blocks.map((block) => (
                              <div
                                  key={block.key}
                                  className={styles.group}
                                  role={block.label ? "group" : undefined}
                                  aria-labelledby={block.label ? block.labelId : undefined}
                              >
                                  {block.label ? (
                                      <div id={block.labelId} className={`${styles.row} ${styles.groupLabel}`}>
                                          <span className={styles.matter}>{block.label}</span>
                                      </div>
                                  ) : null}
                                  {block.rows.map((row) => (
                                      <button
                                          key={row.key}
                                          type="button"
                                          id={row.id}
                                          role={radio ? "menuitemradio" : "menuitem"}
                                          aria-checked={radio ? row.selected : undefined}
                                          data-index={row.index}
                                          data-active={row.token === active ? "true" : undefined}
                                          className={`${styles.row} ${styles.item}`}
                                          disabled={row.disabled}
                                          tabIndex={row.token === active ? 0 : -1}
                                          onMouseEnter={() => {
                                              if (row.disabled) return;
                                              byPointer.current = true;
                                              setActive(row.token);
                                          }}
                                          onClick={() => choose(row)}
                                      >
                                          <span className={styles.matter}>{row.label}</span>
                                          {radio ? (
                                              <span className={styles.check}>
                                                  {row.selected ? <Icon icon={Check} /> : null}
                                              </span>
                                          ) : null}
                                      </button>
                                  ))}
                              </div>
                          ))}
                          </div>
                      </div>,
                      document.body,
                  )
                : null}
        </>
    );
}
