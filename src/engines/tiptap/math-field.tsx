/**
 * The source field of a formula.
 * An inline formula keeps a menu under the formula, outside the editor.
 * A block formula keeps its field in the block, under the formula, so the
 * field takes space in the reading. The block stops the field's keys.
 */

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import styles from "./math-field.module.scss";
import { UNREADABLE, type MathLeave } from "./math.ts";
import { texTokens, type TexKind } from "./tex-source.ts";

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

function blockSlot(editor: Editor, pos: number): HTMLElement | null {
  const dom = editor.view.nodeDOM(pos);
  if (!(dom instanceof HTMLElement)) return null;
  const slot = dom.querySelector("[data-math-slot]");
  return slot instanceof HTMLElement ? slot : null;
}

const tokenClass: Record<Exclude<TexKind, "text">, string> = {
  command: styles.command,
  comment: styles.comment,
  brace: styles.brace,
  number: styles.number,
};

type Span = { start: number; end: number };

function slices(text: string, at: number, span: Span | null): { text: string; marked: boolean }[] {
  if (!span || span.end <= at || span.start >= at + text.length) return [{ text, marked: false }];
  const from = Math.max(span.start, at) - at;
  const to = Math.min(span.end, at + text.length) - at;
  const parts: { text: string; marked: boolean }[] = [];
  if (from > 0) parts.push({ text: text.slice(0, from), marked: false });
  parts.push({ text: text.slice(from, to), marked: true });
  if (to < text.length) parts.push({ text: text.slice(to), marked: false });
  return parts;
}

function lineTokens(line: string, at: number, span: Span | null): ReactNode {
  const body = line === "" ? "\u200b" : line;
  let cursor = at;
  const tokens = line === "" ? [{ kind: "text" as const, text: body }] : texTokens(line);
  return tokens.flatMap((token) => {
    const start = cursor;
    cursor += token.text.length;
    return slices(token.text, start, span).map((part, index) => {
      const tone = token.kind === "text" ? "" : tokenClass[token.kind];
      const name = part.marked ? `${tone} ${styles.mark}`.trim() : tone;
      if (name === "") return part.text;
      return (
        <span key={`${start}-${index}`} className={name}>
          {part.text}
        </span>
      );
    });
  });
}

function highlighted(source: string, span: Span | null): ReactNode {
  let at = 0;
  return source.split("\n").map((line, index) => {
    const start = at;
    at += line.length + 1;
    return (
      <span key={index} className={styles.line}>
        {lineTokens(line, start, span)}
      </span>
    );
  });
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
  onLeave: (place: MathLeave) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const [span, setSpan] = useState<Span | null>(null);
  const block = session.kind === "blockMath";
  const label = block ? "Block math" : "Inline math";
  const slot = block ? blockSlot(editor, session.pos) : null;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    setSpan(null);
    field.focus();
    const end = field.value.length;
    field.setSelectionRange(end, end);
  }, [session.pos, session.kind, slot]);

  useEffect(() => {
    if (!block) return;
    let frame = 0;
    const read = () => {
      const field = fieldRef.current;
      if (!(field instanceof HTMLTextAreaElement) || document.activeElement !== field) return;
      const start = field.selectionStart;
      const end = field.selectionEnd;
      setSpan((current) => {
        if (start === end) return null;
        if (current && current.start === start && current.end === end) return current;
        return { start, end };
      });
    };
    const onSelection = () => {
      read();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", onSelection);
    };
  }, [block]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || block) return;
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
  }, [block, editor, session.pos, error, source]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (composing(event)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onLeave(session.kind === "blockMath" ? "select" : "after");
      return;
    }
    if (
      event.key === "Enter" &&
      event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      session.kind === "blockMath"
    ) {
      event.preventDefault();
      onLeave("sentence");
      return;
    }
    if (event.key === "Enter" && session.kind === "inlineMath") {
      event.preventDefault();
      onLeave("after");
    }
  };

  const onBlur = (event: { currentTarget: HTMLElement }) => {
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
  };

  const note = error ? (
    <p className={styles.note} data-testid="math-error">
      {UNREADABLE}
    </p>
  ) : null;

  if (block) {
    if (!slot) return null;
    return createPortal(
      <div
        className={styles.blockShell}
        onMouseDown={(event) => {
          if (event.target === fieldRef.current) return;
          event.preventDefault();
        }}
      >
        <div className={styles.blockField}>
          <pre className={styles.mirror} aria-hidden="true">
            {highlighted(source, span)}
          </pre>
          <textarea
            ref={fieldRef as never}
            className={styles.blockInput}
            aria-label={label}
            aria-invalid={error || undefined}
            data-testid="math-source"
            value={source}
            placeholder="Formula"
            rows={1}
            spellCheck={false}
            onChange={(event) => onSource(event.target.value)}
            onKeyDown={onKeyDown}
            onBlur={onBlur}
          />
        </div>
        {note}
      </div>,
      slot,
    );
  }

  return (
    <div
      ref={panelRef}
      className={styles.panel}
      onMouseDown={(event) => {
        if (event.target === fieldRef.current) return;
        event.preventDefault();
      }}
    >
      <input
        ref={fieldRef as never}
        className={styles.field}
        type="text"
        aria-label={label}
        aria-invalid={error || undefined}
        data-testid="math-source"
        value={source}
        placeholder="Formula"
        onChange={(event) => onSource(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
      {note}
    </div>
  );
}
