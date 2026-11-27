/* List row.

   The matter inside one row of a list, flat or nested.
   It draws an icon, a word, and, when the caller gives actions, a menu at the end.
   The container draws the row box, and this component does not pad the row.
   A nested list may tell the row that it holds rows, and that a drag is showing it.
   The same menu serves the button at the end and a press of the right button. */

import {
    createContext,
    useContext,
    useLayoutEffect,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
    type ReactNode,
} from "react";
import { ChevronRight, Ellipsis, File, type LucideIcon } from "lucide-react";
import { Button } from "../button";
import { Dropdown, type DropdownEntry } from "../dropdown";
import { Icon } from "../icon";
import styles from "./s.module.scss";

/* What a nested list tells the row.

   The row reads it. A flat list does not give it, and the value is then empty. */

export type ListRowContextValue = {
    depth: number;
    hasChildren: boolean;
    expanded: boolean;
    toggle: () => void;
    preview: boolean;
};

export const ListRowContext = createContext<ListRowContextValue | null>(null);

/* The mark on a part of the row that only takes a press.

   A list that carries rows reads the mark and does not carry that part. */

export const pressOnly = { "data-press-only": "" } as const;

/* What the row is given.

   `line` draws the row box on the row itself. A list draws that box around the row, so a row in a list leaves it unset. */

export type ListRowProps = {
    icon?: LucideIcon;
    label: ReactNode;
    onPress?: (event: MouseEvent<HTMLElement>) => void;
    actions?: readonly DropdownEntry[];
    actionsLabel?: string;
    line?: boolean;
};

/* A point the menu may open on. */

type Point = { x: number; y: number };

/* The corner of the actions button.

   The context-menu key opens the menu from that corner. */

function buttonCorner(menu: HTMLElement | null): Point | null {
    const button = menu?.querySelector("button");
    if (!button) return null;
    const rect = button.getBoundingClientRect();
    return { x: rect.left, y: rect.top };
}

/* The row. */

export function ListRow({
    icon = File,
    label,
    onPress,
    actions,
    actionsLabel = "Actions",
    line = false,
}: ListRowProps) {
    const nested = useContext(ListRowContext);
    const rootRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLSpanElement>(null);
    const keyed = useRef(false);
    const [open, setOpen] = useState(false);
    const [at, setAt] = useState<Point | null>(null);
    const preview = nested?.preview === true;
    const entries = actions ?? [];
    const hasActions = entries.length > 0;
    const menu = hasActions && !preview;

    const menuOpen = open && menu;

    useLayoutEffect(() => {
        const line = rootRef.current?.closest<HTMLElement>("[data-line]");
        if (!line) return;
        if (menuOpen) line.setAttribute("data-menu-open", "");
        else line.removeAttribute("data-menu-open");
        return () => line.removeAttribute("data-menu-open");
    }, [menuOpen]);

    const onOpenChange = (next: boolean) => {
        setOpen(next);
        if (!next) setAt(null);
    };

    const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
        if (!menu) return;
        event.preventDefault();
        event.stopPropagation();
        if (keyed.current) {
            keyed.current = false;
            return;
        }
        const pointer = event.button === 2 || event.ctrlKey;
        const corner = pointer ? null : buttonCorner(menuRef.current);
        if (!pointer && !corner) return;
        setAt(corner ?? { x: event.clientX, y: event.clientY });
        setOpen(true);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (!menu) return;
        const menuKey =
            event.key === "ContextMenu" ||
            (event.key === "F10" && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey);
        if (!menuKey) return;
        const corner = buttonCorner(menuRef.current);
        if (!corner) return;
        event.preventDefault();
        event.stopPropagation();
        keyed.current = true;
        setAt(corner);
        setOpen(true);
    };

    return (
        <div
            ref={rootRef}
            className={line ? `${styles.row} ${styles.line}` : styles.row}
            data-line={line ? "" : undefined}
            onPointerDown={() => {
                keyed.current = false;
            }}
            onClick={
                line && onPress && !preview
                    ? (event) => {
                          if (event.target instanceof Element && event.target.closest("[data-press-only], button")) return;
                          onPress(event);
                      }
                    : undefined
            }
            onContextMenu={onContextMenu}
            onKeyDown={onKeyDown}
        >
            {nested !== null && nested.hasChildren ? (
                <button
                    type="button"
                    className={styles.slot}
                    {...pressOnly}
                    aria-expanded={nested.expanded}
                    aria-label={nested.expanded ? "Collapse" : "Expand"}
                    onClick={(event) => {
                        event.stopPropagation();
                        nested.toggle();
                    }}
                >
                    <span className={styles.glyphs}>
                        <span className={styles.given}>
                            <Icon icon={icon} />
                        </span>
                        <span className={styles.chevron}>
                            <Icon icon={ChevronRight} className={nested.expanded ? styles.turned : undefined} />
                        </span>
                    </span>
                </button>
            ) : (
                <span className={styles.slot}>
                    <Icon icon={icon} />
                </span>
            )}
            <button
                type="button"
                className={styles.word}
                onClick={
                    preview
                        ? undefined
                        : (event) => {
                              if (line) event.stopPropagation();
                              onPress?.(event);
                          }
                }
            >
                {label}
            </button>
            {menu ? (
                <span className={styles.menu} ref={menuRef}>
                    <Dropdown
                        align="end"
                        items={entries}
                        open={menuOpen}
                        at={menu ? at : null}
                        onOpenChange={onOpenChange}
                        trigger={
                            <Button
                                type="button"
                                variant="ghost"
                                size="small"
                                startIcon={Ellipsis}
                                aria-label={actionsLabel}
                                className={styles.actions}
                                {...pressOnly}
                                onPointerDown={(event) => {
                                    keyed.current = false;
                                    event.stopPropagation();
                                }}
                                onClick={() => {
                                    setAt(null);
                                }}
                            />
                        }
                    />
                </span>
            ) : null}
        </div>
    );
}
