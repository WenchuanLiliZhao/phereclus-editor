/**
 * The menu of a table cell.
 * The trigger stands at the top and the end of the cell the menu acts on, centred on its first line,
 * and it is drawn only while the reading holds the caret there or the menu is open.
 * A press of the right button in a cell, and the context-menu key, open the same menu.
 */

import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { CellSelection, cellAround } from "@tiptap/pm/tables";
import { ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, type ButtonProps } from "../../../components/button";
import { Dropdown, type DropdownEntry } from "../../../components/dropdown";
import { isImeKey, scrollParent } from "../shared/dom.ts";
import { TABLE_MENU, runTableAction, tableActionEnabled, tableAnchor, type TableAction } from "./index.ts";
import styles from "./menu.module.scss";

type Point = { x: number; y: number };

const labels: Record<TableAction, string> = {
  "row-above": "Insert row above",
  "row-below": "Insert row below",
  "delete-row": "Delete row",
  "column-left": "Insert column left",
  "column-right": "Insert column right",
  "delete-column": "Delete column",
  merge: "Merge cells",
  split: "Split cell",
  "delete-table": "Delete table",
};

function entries(editor: Editor): DropdownEntry[] {
  return TABLE_MENU.map((group, index) => ({
    key: `group-${index}`,
    items: group.map((action) => ({
      key: action,
      label: labels[action],
      disabled: !tableActionEnabled(editor.state, action),
      onSelect: () => {
        runTableAction(editor, action);
        // The menu returns the focus to its trigger after a choice. The caret belongs in the cell.
        queueMicrotask(() => {
          if (!editor.isDestroyed) editor.view.focus();
        });
      },
    })),
  }));
}

function cellBox(editor: Editor, pos: number): { top: number; right: number } | null {
  const dom = editor.view.nodeDOM(pos);
  if (!(dom instanceof HTMLElement)) return null;
  const box = dom.getBoundingClientRect();
  const style = getComputedStyle(dom);
  const padTop = Number.parseFloat(style.paddingTop) || 0;
  const padEnd = Number.parseFloat(style.paddingRight) || 0;
  const line = Number.parseFloat(style.lineHeight) || 0;
  return { top: box.top + padTop + line / 2, right: box.right - padEnd };
}

function readingFocused(editor: Editor): boolean {
  const active = document.activeElement;
  return active instanceof Node && (active === editor.view.dom || editor.view.dom.contains(active));
}

/** The cell menu, mounted beside the editor. */
export function TableMenuHost({ editor }: { editor: Editor | null }) {
  const [, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<Point | null>(null);
  const [box, setBox] = useState<{ top: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);

  const live = editor && !editor.isDestroyed ? editor : null;
  const pos = live ? tableAnchor(live.state) : null;
  const shown = live !== null && pos !== null && (open || readingFocused(live));

  useEffect(() => {
    if (!live) return;
    const bump = () => setTick((value) => value + 1);
    live.on("transaction", bump);
    live.on("focus", bump);
    live.on("blur", bump);
    return () => {
      live.off("transaction", bump);
      live.off("focus", bump);
      live.off("blur", bump);
    };
  }, [live]);

  useEffect(() => {
    if (!live) return;
    const dom = live.view.dom;
    const onContextMenu = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const cell = event.target.closest("td, th");
      if (!cell || !dom.contains(cell)) return;
      const found = live.view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (!found) return;
      const $cell = cellAround(live.state.doc.resolve(found.pos));
      if (!$cell) return;
      event.preventDefault();
      const selection = live.state.selection;
      const inside =
        selection instanceof CellSelection
          ? selection.ranges.some((range) => range.$from.pos <= found.pos && found.pos <= range.$to.pos)
          : cellAround(selection.$from)?.pos === $cell.pos;
      if (!inside) live.view.dispatch(live.state.tr.setSelection(TextSelection.near(live.state.doc.resolve(found.pos))));
      setAt({ x: event.clientX, y: event.clientY });
      setOpen(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isImeKey(event)) return;
      const menuKey =
        event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey);
      if (!menuKey || tableAnchor(live.state) === null) return;
      const corner = triggerRef.current?.getBoundingClientRect();
      event.preventDefault();
      event.stopPropagation();
      setAt(corner ? { x: corner.right, y: corner.bottom } : null);
      setOpen(true);
    };
    dom.addEventListener("contextmenu", onContextMenu);
    dom.addEventListener("keydown", onKeyDown, true);
    return () => {
      dom.removeEventListener("contextmenu", onContextMenu);
      dom.removeEventListener("keydown", onKeyDown, true);
    };
  }, [live]);

  useLayoutEffect(() => {
    if (!live || pos === null) {
      setBox(null);
      return;
    }
    const place = () => setBox(cellBox(live, pos));
    place();
    const parent = scrollParent(live.view.dom);
    parent?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    const observer = new ResizeObserver(place);
    observer.observe(live.view.dom);
    return () => {
      parent?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      observer.disconnect();
    };
  }, [live, pos, live?.state.doc]);

  useEffect(() => {
    if (pos === null) setOpen(false);
  }, [pos]);

  if (!live || !shown || !box) return null;
  return (
    <div className={styles.host} style={{ top: box.top, left: box.right }}>
      <span ref={triggerRef} className={styles.trigger}>
        <Dropdown
          size="small"
          align="end"
          items={entries(live)}
          open={open}
          at={at}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setAt(null);
          }}
          trigger={
            <Button
              type="button"
              variant="outlined"
              size="small"
              startIcon={ChevronDown as NonNullable<ButtonProps["startIcon"]>}
              aria-label="Cell options"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setAt(null)}
            />
          }
        />
      </span>
    </div>
  );
}
