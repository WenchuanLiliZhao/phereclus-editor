/**
 * The source field of a formula.
 * It stands outside the editor element, under the formula it previews.
 */

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import type { Editor } from "@tiptap/core";
import styles from "./math-field.module.scss";
import { UNREADABLE } from "./math.ts";

export type MathSession = {
  pos: number;
  kind: "inlineMath" | "blockMath";
};

function composing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

function scrollParent(node: HTMLElement): HTMLElement | null {
  let current = node.parentElement;
  while (current) {
    const overflow = getComputedStyle(current).overflowY;
    if (overflow === "auto" || overflow === "scroll") return current;
    current = current.parentElement;
  }
  return null;
}

function gapOf(node: HTMLElement): number {
  const raw = getComputedStyle(node).getPropertyValue("--sp-1");
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 4;
}

export function MathSource({
  editor,
  session,
  source,
  error,
  onSource,
  onLeave,
}: {
  editor: Editor;
  session: MathSession;
  source: string;
  error: boolean;
  onSource: (value: string) => void;
  onLeave: (place: "stay" | "after") => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const label = session.kind === "blockMath" ? "Block math" : "Inline math";

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.focus();
    const end = field.value.length;
    field.setSelectionRange(end, end);
  }, [session.pos, session.kind]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = () => {
      const dom = editor.view.nodeDOM(session.pos);
      if (!(dom instanceof HTMLElement)) return;
      const math = dom.querySelector("mjx-math");
      const mathRect = math instanceof HTMLElement ? math.getBoundingClientRect() : null;
      const rect = mathRect && mathRect.width > 0 ? mathRect : dom.getBoundingClientRect();
      const scroller = scrollParent(dom);
      const port = scroller?.getBoundingClientRect();
      const visible = port ? rect.bottom > port.top && rect.top < port.bottom : rect.bottom > 0 && rect.top < window.innerHeight;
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
    const dom = editor.view.nodeDOM(session.pos);
    const scroller = dom instanceof HTMLElement ? scrollParent(dom) : null;
    const observer = dom instanceof HTMLElement ? new ResizeObserver(place) : null;
    if (dom instanceof HTMLElement && observer) observer.observe(dom);
    scroller?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      observer?.disconnect();
      scroller?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [editor, session.pos, error, source]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (composing(event)) return;
    if (event.key === "Escape" || (event.key === "Enter" && session.kind === "inlineMath")) {
      event.preventDefault();
      onLeave("after");
    }
  };

  const fieldProps = {
    ref: fieldRef as never,
        className: session.kind === "blockMath" ? `${styles.field} ${styles.block}` : styles.field,
    "aria-label": label,
    "aria-invalid": error || undefined,
    "data-testid": "math-source",
    value: source,
    placeholder: "Formula",
    onChange: (event: { target: { value: string } }) => onSource(event.target.value),
    onKeyDown,
    onBlur: (event: { currentTarget: HTMLElement }) => {
      const node = event.currentTarget;
      if (node.isConnected) {
        onLeave("stay");
        return;
      }
      requestAnimationFrame(() => {
        const back = document.querySelector("[data-testid='math-source']");
        if (back instanceof HTMLElement && document.activeElement === back) return;
        onLeave("stay");
      });
    },
  };

  return (
    <div
      ref={panelRef}
      className={styles.panel}
      onMouseDown={(event) => {
        if (event.target === fieldRef.current) return;
        event.preventDefault();
      }}
    >
      {session.kind === "blockMath" ? <textarea {...fieldProps} rows={2} /> : <input {...fieldProps} type="text" />}
      {error ? (
        <p className={styles.note} data-testid="math-error">
          {UNREADABLE}
        </p>
      ) : null}
    </div>
  );
}
