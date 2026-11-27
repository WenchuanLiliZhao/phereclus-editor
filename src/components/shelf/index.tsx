/* Shelf.

   A grid of covers. The caller names each cover, and the shelf reports
   an open and a request for a new cover. When a cover is given actions,
   a mark at its corner opens them, and a press of the right button opens
   the same menu. The shelf does not know what a cover holds. */

import { useRef, useState, type JSX, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Ellipsis, Plus } from "lucide-react";
import { Button, type ButtonProps } from "../button";
import { Dropdown, type DropdownEntry } from "../dropdown";
import { Icon } from "../icon";
import styles from "./s.module.scss";

/* One cover the shelf is given. */

export type ShelfItem = {
    id: string;
    title: string;
    detail?: ReactNode;
    actions?: readonly DropdownEntry[];
};

/* A point the menu may open on. */

type Point = { x: number; y: number };

/* The corner of the actions mark.

   The context-menu key opens the menu from that corner. */

function buttonCorner(menu: HTMLElement | null): Point | null {
    const button = menu?.querySelector("button");
    if (!button) return null;
    const rect = button.getBoundingClientRect();
    return { x: rect.left, y: rect.top };
}

/* One cover.

   The title names the cover. When actions are given, a mark at the corner
   opens them. The mark is not inside the cover, so the two controls are
   not nested. A press of the right button opens the same menu. */

function Cover(props: {
    item: ShelfItem;
    actionsLabel: string;
    onOpen: (id: string, event: { metaKey: boolean }) => void;
}): JSX.Element {
    const menuRef = useRef<HTMLSpanElement>(null);
    const keyed = useRef(false);
    const [open, setOpen] = useState(false);
    const [at, setAt] = useState<Point | null>(null);
    const entries = props.item.actions ?? [];
    const menu = entries.length > 0;
    const menuOpen = open && menu;

    const onOpenChange = (next: boolean) => {
        setOpen(next);
        if (!next) setAt(null);
    };

    const onContextMenu = (event: MouseEvent<HTMLElement>) => {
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

    const onKeyDown = (event: KeyboardEvent<HTMLLIElement>) => {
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
        <li
            className={styles.item}
            data-menu-open={menuOpen ? "" : undefined}
            onPointerDown={() => {
                keyed.current = false;
            }}
            onKeyDown={onKeyDown}
        >
            <button
                type="button"
                className={styles.cover}
                aria-label={props.item.title}
                onClick={(event) => {
                    props.onOpen(props.item.id, event);
                }}
                onContextMenu={onContextMenu}
            >
                <span className={styles.title}>{props.item.title}</span>
            </button>
            {menu ? (
                <span className={styles.menu} ref={menuRef} onContextMenu={onContextMenu}>
                    <Dropdown
                        align="end"
                        items={entries}
                        open={menuOpen}
                        at={at}
                        onOpenChange={onOpenChange}
                        trigger={
                            <Button
                                type="button"
                                variant="ghost"
                                size="small"
                                startIcon={Ellipsis as NonNullable<ButtonProps["startIcon"]>}
                                aria-label={props.actionsLabel}
                                className={styles.actions}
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
            {props.item.detail != null ? <div className={styles.detail}>{props.item.detail}</div> : null}
        </li>
    );
}

/* The shelf. */

export function Shelf(props: {
    label: string;
    items: readonly ShelfItem[];
    onOpen: (id: string, event: { metaKey: boolean }) => void;
    newLabel: string;
    onNew: () => void;
    actionsLabel?: string;
}): JSX.Element {
    const actionsLabel = props.actionsLabel ?? "Actions";
    return (
        <ul className={styles.shelf} aria-label={props.label}>
            {props.items.map((item) => (
                <Cover key={item.id} item={item} actionsLabel={actionsLabel} onOpen={props.onOpen} />
            ))}
            <li className={styles.item}>
                <button
                    type="button"
                    className={`${styles.cover} ${styles.newCover}`}
                    aria-label={props.newLabel}
                    onClick={props.onNew}
                >
                    <Icon icon={Plus} />
                    <span className={styles.newLabel}>{props.newLabel}</span>
                </button>
            </li>
        </ul>
    );
}
