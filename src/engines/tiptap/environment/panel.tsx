/**
 * The menu of an environment.
 * A click on the head opens it, and it edits the title. The field shows its name.
 */

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { bindEnvironmentPanel } from "../../../blocks/environment/head.ts";
import { gapOf, isImeKey, scrollParent } from "../shared/dom.ts";
import { replaceTitle, titleText } from "../shared/title.ts";
import styles from "./panel.module.scss";

/** Enter and Escape leave the menu. A composing Enter, including the 229 follow-up, does not. */
export function leavesOnEnvironmentKey(event: KeyboardEvent): boolean {
  if (isImeKey(event)) return false;
  return event.key === "Enter" || event.key === "Escape";
}

/** Writes the title and returns whether the document changed. The history group is closed first. */
export function writeEnvironmentTitle(editor: Editor, environmentPos: number, title: string): boolean {
  const node = editor.state.doc.nodeAt(environmentPos);
  if (!node || node.type.name !== "environment" || titleText(node) === title) return false;
  editor.view.dispatch(replaceTitle(closeHistory(editor.state.tr), environmentPos, title));
  return true;
}

function headElement(editor: Editor, environmentPos: number): HTMLElement | null {
  if (editor.isDestroyed) return null;
  const dom = editor.view.nodeDOM(environmentPos);
  if (!(dom instanceof HTMLElement)) return null;
  const head = dom.querySelector("[data-environment-head]");
  return head instanceof HTMLElement ? head : null;
}

function EnvironmentPanel({ editor, pos, onClose }: { editor: Editor; pos: number; onClose: () => void }) {
  const opened = editor.state.doc.nodeAt(pos);
  const [title, setTitle] = useState(() => (opened && opened.type.name === "environment" ? titleText(opened) : ""));
  const titleRef = useRef(title);
  titleRef.current = title;
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const leave = () => {
    writeEnvironmentTitle(editor, pos, titleRef.current);
    onCloseRef.current();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const focus = () => {
      field.focus();
      const end = field.value.length;
      field.setSelectionRange(end, end);
    };
    focus();
    const frame = requestAnimationFrame(focus);
    return () => cancelAnimationFrame(frame);
  }, [pos]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const panel = panelRef.current;
      const target = event.target;
      if (panel && target instanceof Node && panel.contains(target)) return;
      leaveRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = () => {
      const head = headElement(editor, pos);
      if (!head) {
        panel.classList.add(styles.away);
        return;
      }
      const rect = head.getBoundingClientRect();
      const scroller = scrollParent(head);
      const port = scroller?.getBoundingClientRect();
      const visible = port
        ? rect.bottom > port.top && rect.top < port.bottom
        : rect.bottom > 0 && rect.top < window.innerHeight;
      panel.classList.toggle(styles.away, !visible);
      const gap = gapOf(panel);
      const body = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scale-body")) || 17;
      const width = Math.max(rect.width, body * 16);
      const maxLeft = Math.max(gap, window.innerWidth - width - gap);
      panel.style.width = `${width}px`;
      panel.style.left = `${Math.min(Math.max(rect.left, gap), maxLeft)}px`;
      const height = panel.offsetHeight;
      const belowRoom = window.innerHeight - rect.bottom - gap;
      const aboveRoom = rect.top - gap;
      const below = belowRoom >= aboveRoom;
      panel.style.top = `${below ? rect.bottom + gap : Math.max(gap, rect.top - gap - height)}px`;
    };
    place();
    const head = headElement(editor, pos);
    const scroller = head ? scrollParent(head) : null;
    const observer = new ResizeObserver(place);
    if (head) observer.observe(head);
    observer.observe(panel);
    scroller?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      scroller?.removeEventListener("scroll", place);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [editor, pos]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!leavesOnEnvironmentKey(event.nativeEvent)) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  };

  return (
    <div
      ref={panelRef}
      className={styles.panel}
      data-testid="environment-panel"
      onMouseDown={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("input, button")) return;
        event.preventDefault();
      }}
    >
      <label className={styles.field}>
        <span className={styles.key}>Name</span>
        {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
        <input
          ref={fieldRef}
          className={styles.text}
          type="text"
          aria-label="Name"
          spellCheck={false}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </label>
    </div>
  );
}

export function EnvironmentPanelHost({ editor }: { editor: Editor | null }) {
  const [pos, setPos] = useState<number | null>(null);
  const editorRef = useRef(editor);
  editorRef.current = editor;

  useEffect(() => {
    bindEnvironmentPanel((view, environmentPos) => {
      const current = editorRef.current;
      if (!current || current.isDestroyed || view !== current.view) return;
      setPos(environmentPos);
    });
    return () => {
      bindEnvironmentPanel(null);
    };
  }, []);

  if (!editor || editor.isDestroyed || pos === null) return null;
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== "environment") return null;
  return <EnvironmentPanel key={pos} editor={editor} pos={pos} onClose={() => setPos(null)} />;
}
