/* Tab row.

   A horizontal row of tabs. The caller names each tab and which one is
   current, and the row reports a choice, a close, and a new order.
   A drag along the row moves that tab. A line marks the place it will take,
   including the place before the first tab and the place after the last.
   A ghost of the tab follows the pointer. Escape leaves the order as it was.
   The row does not know what a tab holds. */

import { useEffect, useRef, useState, type JSX, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button, type ButtonProps } from "../button";
import { tabDropIndex } from "./order.ts";
import styles from "./s.module.scss";

/* How far a press may wander before it is a drag. */
const SLOP = 16;

/* The band at either end of the row that scrolls the tabs while a drag holds. */
const EDGE = 24;
const STEP = 16;

type Drag = {
    id: string;
    to: number;
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
    width: number;
};

function centersOf(row: HTMLElement): { ids: string[]; centers: number[] } {
    const tabs = [...row.querySelectorAll<HTMLElement>("[role='tab']")];
    return {
        ids: tabs.map((tab) => tab.dataset.tabId ?? ""),
        centers: tabs.map((tab) => {
            const rect = tab.getBoundingClientRect();
            return rect.left + rect.width / 2;
        }),
    };
}

function dropAt(row: HTMLElement, id: string, clientX: number): number | null {
    const { ids, centers } = centersOf(row);
    const from = ids.indexOf(id);
    if (from < 0) return null;
    return tabDropIndex(from, centers, clientX);
}

function nudge(row: HTMLElement, clientX: number): void {
    const rect = row.getBoundingClientRect();
    if (clientX < rect.left + EDGE) row.scrollLeft -= STEP;
    else if (clientX > rect.right - EDGE) row.scrollLeft += STEP;
}

function inEdge(row: HTMLElement, clientX: number): boolean {
    const rect = row.getBoundingClientRect();
    return clientX < rect.left + EDGE || clientX > rect.right - EDGE;
}

export function TabRow(props: {
    tabs: readonly { id: string; title: string }[];
    activeId: string | null;
    label: string;
    onActivate: (id: string) => void;
    onClose: (id: string) => void;
    onReorder: (id: string, toIndex: number) => void;
}): JSX.Element {
    const rowRef = useRef<HTMLDivElement>(null);
    const endRef = useRef<(() => void) | null>(null);
    const activateRef = useRef(props.onActivate);
    const reorderRef = useRef(props.onReorder);
    const [drag, setDrag] = useState<Drag | null>(null);
    activateRef.current = props.onActivate;
    reorderRef.current = props.onReorder;

    useEffect(() => () => endRef.current?.(), []);

    const from = drag === null ? -1 : props.tabs.findIndex((tab) => tab.id === drag.id);
    const carried = drag === null ? null : (props.tabs.find((tab) => tab.id === drag.id) ?? null);

    const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || endRef.current) return;
        const hit = event.target;
        if (!(hit instanceof Element)) return;
        if (hit.closest("button")) return;
        const tab = hit.closest<HTMLElement>("[role='tab']");
        const id = tab?.dataset.tabId;
        const row = rowRef.current;
        if (!id || !tab || !row || !row.contains(tab)) return;
        const origin = props.tabs.findIndex((item) => item.id === id);
        if (origin < 0) return;

        const pointerId = event.pointerId;
        const startX = event.clientX;
        const startY = event.clientY;
        let pointerX = event.clientX;
        let pointerY = event.clientY;
        let started = false;
        let ended = false;
        let frame = 0;
        const place = { id, to: origin };
        const rect = tab.getBoundingClientRect();
        const held = {
            offsetX: startX - rect.left,
            offsetY: startY - rect.top,
            width: rect.width,
        };

        const publish = (clientX: number, clientY: number) => {
            const current = rowRef.current;
            if (!current) return;
            nudge(current, clientX);
            const to = dropAt(current, id, clientX);
            if (to !== null) place.to = to;
            const next: Drag = {
                id,
                to: place.to,
                x: clientX,
                y: clientY,
                offsetX: held.offsetX,
                offsetY: held.offsetY,
                width: held.width,
            };
            setDrag((previous) => {
                if (
                    previous !== null &&
                    previous.id === next.id &&
                    previous.to === next.to &&
                    previous.x === next.x &&
                    previous.y === next.y &&
                    previous.width === next.width
                ) {
                    return previous;
                }
                return next;
            });
        };

        const stopScroll = () => {
            if (frame === 0) return;
            window.cancelAnimationFrame(frame);
            frame = 0;
        };

        const scroll = () => {
            if (frame !== 0 || ended || !started) return;
            frame = window.requestAnimationFrame(() => {
                frame = 0;
                const current = rowRef.current;
                if (ended || !started || !current || !inEdge(current, pointerX)) return;
                publish(pointerX, pointerY);
                scroll();
            });
        };

        const finish = (apply: boolean) => {
            if (ended) return;
            ended = true;
            stopScroll();
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            window.removeEventListener("keydown", onKey);
            endRef.current = null;
            setDrag(null);
            if (!started) return;
            window.addEventListener(
                "click",
                (clickEvent) => {
                    clickEvent.preventDefault();
                    clickEvent.stopPropagation();
                },
                { capture: true, once: true },
            );
            if (!apply) return;
            activateRef.current(id);
            if (place.to !== origin) reorderRef.current(id, place.to);
        };

        const onKey = (keyEvent: KeyboardEvent) => {
            if (keyEvent.key === "Escape") finish(false);
        };

        const onUp = (upEvent: PointerEvent) => {
            if (upEvent.pointerId !== pointerId) return;
            pointerX = upEvent.clientX;
            pointerY = upEvent.clientY;
            if (started) publish(pointerX, pointerY);
            finish(true);
        };

        const onMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId || ended) return;
            pointerX = moveEvent.clientX;
            pointerY = moveEvent.clientY;
            if (!started) {
                const dx = moveEvent.clientX - startX;
                const dy = moveEvent.clientY - startY;
                if (dx * dx + dy * dy < SLOP) return;
                started = true;
            }
            moveEvent.preventDefault();
            publish(pointerX, pointerY);
            scroll();
        };

        endRef.current = () => finish(false);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        window.addEventListener("keydown", onKey);
    };

    return (
        <div
            ref={rowRef}
            className={styles.tabRow}
            role="tablist"
            aria-label={props.label}
            data-dragging={drag ? "true" : undefined}
            onPointerDown={onPointerDown}
        >
            {props.tabs.map((tab, index) => (
                <div
                    key={tab.id}
                    className={styles.tab}
                    role="tab"
                    data-tab-id={tab.id}
                    data-source={drag?.id === tab.id ? "true" : undefined}
                    data-insert={
                        drag !== null && from >= 0 && drag.to !== from && index === drag.to
                            ? drag.to < from
                                ? "before"
                                : "after"
                            : undefined
                    }
                    aria-selected={tab.id === props.activeId}
                    draggable={false}
                    tabIndex={0}
                    onClick={() => props.onActivate(tab.id)}
                    onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        props.onActivate(tab.id);
                    }}
                >
                    <span className={styles.title}>{tab.title}</span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="small"
                        aria-label="Close"
                        className={styles.close}
                        startIcon={X as NonNullable<ButtonProps["startIcon"]>}
                        onClick={(event) => {
                            event.stopPropagation();
                            props.onClose(tab.id);
                        }}
                    />
                </div>
            ))}
            {drag !== null && carried !== null
                ? createPortal(
                      <div
                          className={styles.ghost}
                          data-tab-ghost=""
                          data-isolated=""
                          aria-hidden="true"
                          style={{
                              left: drag.x - drag.offsetX,
                              top: drag.y - drag.offsetY,
                              width: drag.width,
                          }}
                      >
                          <span className={styles.title}>{carried.title}</span>
                          <X className={styles.mark} aria-hidden="true" />
                      </div>,
                      document.body,
                  )
                : null}
        </div>
    );
}
