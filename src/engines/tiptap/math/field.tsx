/**
 * The source field of a formula.
 * An inline formula keeps a menu under the formula, outside the editor.
 * A block formula keeps its field in the block, under the formula, so the
 * field takes space in the reading. The block stops the field's keys.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import styles from "./field.module.scss";
import {
  applySuggestion,
  closingPair,
  commandPool,
  environmentPool,
  overtypeCloser,
  pairBackspace,
  stemAt,
  suggestions,
  type CompletionMacro,
  type Suggestion,
} from "./complete.ts";
import { formulaCatalog } from "./face.ts";
import { type MathLeave } from "./insert.ts";
import { UNREADABLE } from "./index.ts";
import { texTokens, type TexKind } from "./tex.ts";
import { gapOf, scrollParent } from "../shared/dom.ts";

export type MathSession = {
  pos: number;
  kind: "inlineMath" | "blockMath";
};

function composing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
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

function SuggestList({
  joined,
  command,
  items,
  lit,
  onTake,
}: {
  joined: boolean;
  command: boolean;
  items: readonly Suggestion[];
  lit: number;
  onTake: (item: Suggestion) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    listRef.current?.querySelector("[data-active='true']")?.scrollIntoView({ block: "nearest" });
  }, [lit, items]);
  if (items.length === 0) return null;
  return (
    // The suggestion list is not the package dropdown. The field keeps the caret. Tab and Enter accept the lit row and close the list.
    <div
      ref={listRef}
      id="math-suggest"
      className={joined ? styles.suggestJoined : styles.suggestApart}
      role="listbox"
      aria-label="Formula suggestions"
    >
      {items.map((item, index) => (
        <button
          key={`${item.custom ? "macro" : "command"}-${item.name}`}
          type="button"
          role="option"
          id={`math-suggest-${index}`}
          className={styles.suggestRow}
          data-active={index === lit ? "true" : undefined}
          aria-selected={index === lit}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onTake(item)}
        >
          <span className={styles.suggestName}>{command ? `\\${item.name}` : item.name}</span>
          {item.detail !== "" ? <span className={styles.suggestDetail}>{item.detail}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function MathSource({
  editor,
  session,
  source,
  error,
  macros,
  onSource,
  onLeave,
}: {
  editor: Editor;
  session: MathSession;
  source: string;
  error: boolean;
  macros: readonly CompletionMacro[];
  onSource: (value: string) => void;
  onLeave: (place: MathLeave) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  // The text written by the last accepted row. The caret then rests on that
  // name, which is still a stem, and a selection change would open the list
  // again on that one row. The list stays closed until the text changes.
  const accepted = useRef<string | null>(null);
  const [span, setSpan] = useState<Span | null>(null);
  const [caret, setCaret] = useState(0);
  const [lit, setLit] = useState(0);
  const [forced, setForced] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const block = session.kind === "blockMath";
  const label = block ? "Block math" : "Inline math";
  const slot = block ? blockSlot(editor, session.pos) : null;
  const catalog = useMemo(() => formulaCatalog(), []);
  const commands = useMemo(() => commandPool(catalog.commands, macros), [catalog, macros]);
  const environments = useMemo(() => environmentPool(catalog.environments), [catalog]);
  const stem = stemAt(source, caret);
  const held = accepted.current !== null && source === accepted.current;
  const shown =
    stem && !dismissed && !held && (stem.prefix.length > 0 || forced)
      ? suggestions(stem.prefix, stem.kind === "environment" ? environments : commands)
      : [];
  const active = shown.length === 0 ? 0 : Math.min(lit, shown.length - 1);

  function commit(next: string, at: number) {
    if (next === source) {
      const field = fieldRef.current;
      field?.setSelectionRange(at, at);
      setCaret(at);
      return;
    }
    pendingCaret.current = at;
    onSource(next);
  }

  function take(item: Suggestion) {
    if (!stem) return;
    const next = applySuggestion(source, stem, item);
    accepted.current = next.source;
    setForced(false);
    setDismissed(true);
    setLit(0);
    commit(next.source, next.caret);
  }

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    setSpan(null);
    field.focus();
    const end = field.value.length;
    field.setSelectionRange(end, end);
    setCaret(end);
    setForced(false);
    setDismissed(false);
    setLit(0);
    accepted.current = null;
  }, [session.pos, session.kind, slot]);

  // A stem change opens the list again, except while the text is still the
  // row just accepted. Moving the caret on that text is not a new stem.
  useEffect(() => {
    if (accepted.current !== null && source === accepted.current) {
      setLit(0);
      return;
    }
    accepted.current = null;
    setDismissed(false);
    setLit(0);
  }, [stem?.kind, stem?.from, stem?.prefix, source]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    const next = pendingCaret.current;
    if (!field || next === null) return;
    pendingCaret.current = null;
    field.setSelectionRange(next, next);
    setCaret(next);
  }, [source]);

  useEffect(() => {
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
      const field = fieldRef.current;
      if (field && document.activeElement === field) setCaret(field.selectionStart ?? 0);
      if (!block) return;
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
  }, [block, editor, session.pos, error, source, shown.length]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (composing(event)) return;
    const field = event.currentTarget;
    const start = field.selectionStart ?? 0;
    const end = field.selectionEnd ?? 0;
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    if ((event.metaKey || event.ctrlKey) && event.key === " " && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      accepted.current = null;
      setDismissed(false);
      setForced(true);
      return;
    }
    if (shown.length > 0) {
      if (event.key === "ArrowDown" && plain) {
        event.preventDefault();
        setLit((active + 1) % shown.length);
        return;
      }
      if (event.key === "ArrowUp" && plain) {
        event.preventDefault();
        setLit((active - 1 + shown.length) % shown.length);
        return;
      }
      if ((event.key === "Tab" || event.key === "Enter") && plain) {
        event.preventDefault();
        const item = shown[active];
        if (item) take(item);
        return;
      }
      if (event.key === "Escape" && plain) {
        event.preventDefault();
        setForced(false);
        setDismissed(true);
        setLit(0);
        return;
      }
    }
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
      return;
    }
    if (event.key === "Backspace" && plain) {
      const cleared = pairBackspace(source, start, end);
      if (cleared) {
        event.preventDefault();
        commit(cleared.source, cleared.caret);
      }
    }
    if (event.key.length === 1 && plain) {
      const wrapped = closingPair(source, start, end, event.key);
      const stepped = wrapped ?? overtypeCloser(source, start, end, event.key);
      if (stepped) {
        event.preventDefault();
        commit(stepped.source, stepped.caret);
        return;
      }
    }
    if (event.key === "Tab" && plain) {
      event.preventDefault();
      const item = shown[0];
      if (stem && stem.prefix.length > 0 && item) take(item);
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
            aria-autocomplete="list"
            aria-expanded={shown.length > 0}
            aria-controls={shown.length > 0 ? "math-suggest" : undefined}
            aria-activedescendant={shown.length > 0 ? `math-suggest-${active}` : undefined}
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
        <SuggestList joined={false} command={stem?.kind !== "environment"} items={shown} lit={active} onTake={take} />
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
        aria-autocomplete="list"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length > 0 ? "math-suggest" : undefined}
        aria-activedescendant={shown.length > 0 ? `math-suggest-${active}` : undefined}
        data-testid="math-source"
        value={source}
        placeholder="Formula"
        onChange={(event) => onSource(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
      {note}
      <SuggestList joined command={stem?.kind !== "environment"} items={shown} lit={active} onTake={take} />
    </div>
  );
}
