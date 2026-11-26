/**
 * One note beside the reading: its body, its source, and the formula it draws.
 */

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { openStatementTarget } from "../../../blocks/statement/reference.ts";
import type { StatementTargets } from "../../../blocks/statement/targets.ts";
import { commentTokens, parseComment, type CommentBlock, type CommentInline, type CommentTokenKind } from "./source.ts";
import { UNREADABLE } from "../math/index.ts";
import { drawFormula, formulaReads } from "../math/face.ts";
import { isImeKey } from "../shared/dom.ts";
import styles from "./notes.module.scss";
import type { Column, NoteModel, OpenState } from "./layout.ts";

const tokenClass: Record<Exclude<CommentTokenKind, "text">, string> = {
  command: styles.command,
  comment: styles.comment,
  brace: styles.brace,
  number: styles.number,
  link: styles.target,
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

function highlighted(source: string, span: Span | null): ReactNode {
  const lines: ReactNode[] = [];
  let line: ReactNode[] = [];
  let at = 0;
  let key = 0;
  const pushLine = () => {
    lines.push(
      <span key={key} className={styles.line}>
        {line.length > 0 ? line : "\u200b"}
      </span>,
    );
    key += 1;
    line = [];
  };
  for (const token of commentTokens(source)) {
    const tone = token.kind === "text" ? "" : tokenClass[token.kind];
    const parts = token.text.split("\n");
    parts.forEach((part, index) => {
      const start = at;
      at += part.length;
      for (const piece of slices(part, start, span)) {
        if (piece.text === "") continue;
        if (tone === "" && !piece.marked) line.push(piece.text);
        else {
          const name = piece.marked ? `${tone} ${styles.selection}`.trim() : tone;
          line.push(
            <span key={key} className={name}>
              {piece.text}
            </span>,
          );
          key += 1;
        }
      }
      if (index < parts.length - 1) {
        at += 1;
        pushLine();
      }
    });
  }
  pushLine();
  return lines;
}

function unreadableInline(inline: CommentInline): boolean {
  if (inline.type === "math") return !formulaReads(inline.latex, false);
  if (inline.type === "em" || inline.type === "strong") return inline.children.some(unreadableInline);
  return false;
}

function unreadable(source: string): boolean {
  for (const block of parseComment(source)) {
    if (block.type === "display" && block.latex.trim() !== "" && !formulaReads(block.latex, true)) return true;
    const inlines =
      block.type === "paragraph" ? block.children : block.type === "bullet" || block.type === "ordered" ? block.items.flat() : [];
    if (inlines.some(unreadableInline)) return true;
  }
  return false;
}

function Formula({ latex, display }: { latex: string; display: boolean }) {
  const host = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(() => latex.trim() !== "" && !formulaReads(latex, display));
  useLayoutEffect(() => {
    if (latex.trim() !== "" && !formulaReads(latex, display)) {
      setFailed(true);
      return;
    }
    const node = host.current;
    if (!node) return;
    let live = true;
    const em = Number.parseFloat(getComputedStyle(node).fontSize) || 17;
    drawFormula(latex, display, null, em, (result) => {
      if (!live || host.current !== node) return;
      if (!result.ok || result.failed) {
        setFailed(true);
        return;
      }
      setFailed(false);
      node.replaceChildren(result.node);
    });
    return () => {
      live = false;
    };
  }, [display, latex]);
  if (failed) {
    const Tag = display ? "div" : "span";
    return <Tag className={styles.bad}>{latex}</Tag>;
  }
  return display ? <div ref={host as never} /> : <span ref={host as never} />;
}

function Inlines({ children, targets }: { children: readonly CommentInline[]; targets: StatementTargets }) {
  return children.map((inline, index) => {
    if (inline.type === "text") return <span key={index}>{inline.text}</span>;
    if (inline.type === "math") return <Formula key={index} latex={inline.latex} display={false} />;
    if (inline.type === "code") {
      return (
        <code key={index} className={styles.code}>
          {inline.text}
        </code>
      );
    }
    if (inline.type === "em" || inline.type === "strong") {
      const Tag = inline.type === "em" ? "em" : "strong";
      return (
        <Tag key={index}>
          <Inlines children={inline.children} targets={targets} />
        </Tag>
      );
    }
    const missing = inline.kind === "statement" && !targets.has(inline.id);
    return (
      <button
        key={index}
        type="button"
        className={missing ? `${styles.link} ${styles.missing}` : styles.link}
        data-comment-link={inline.kind}
        data-href={inline.kind === "external" ? inline.href : undefined}
        data-id={inline.kind === "statement" ? inline.id : undefined}
      >
        {inline.text}
      </button>
    );
  });
}

export function markClip(reading: HTMLElement) {
  const limited = getComputedStyle(reading).maxHeight !== "none";
  const clipped = limited && reading.scrollHeight > reading.clientHeight + 0.5;
  if (clipped) reading.dataset.clipped = "true";
  else delete reading.dataset.clipped;
}

function CommentBody({ source, targets, clamp }: { source: string; targets: StatementTargets; clamp: boolean }) {
  const readingRef = useRef<HTMLDivElement>(null);
  const blocks: CommentBlock[] = parseComment(source);
  useLayoutEffect(() => {
    const reading = readingRef.current;
    if (!reading) return;
    const measure = () => markClip(reading);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(reading);
    for (const child of Array.from(reading.children)) observer.observe(child);
    return () => observer.disconnect();
  });
  const className = clamp ? `${styles.reading} ${styles.clamp}` : styles.reading;
  return (
    <div ref={readingRef} className={className} data-reading="">
      {blocks.map((block, index) => {
        if (block.type === "paragraph") {
          return (
            <p key={index}>
              <Inlines children={block.children} targets={targets} />
            </p>
          );
        }
        if (block.type === "display") return <Formula key={index} latex={block.latex} display />;
        const List = block.type === "bullet" ? "ul" : "ol";
        return (
          <List key={index}>
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>
                <Inlines children={item} targets={targets} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

function SourceField({
  initial,
  targets,
  sourceText,
  label,
}: {
  initial: string;
  targets: StatementTargets;
  sourceText: { current: string };
  label: string;
}) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [source, setSource] = useState(initial);
  const [preview, setPreview] = useState(initial);
  const [span, setSpan] = useState<Span | null>(null);
  const caretRef = useRef<number | null>(null);
  const frame = useRef(0);
  sourceText.current = source;

  function apply(value: string, caret: number | null) {
    sourceText.current = value;
    caretRef.current = caret;
    setSource(value);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setPreview(value));
  }

  useLayoutEffect(() => {
    const caret = caretRef.current;
    if (caret === null) return;
    caretRef.current = null;
    fieldRef.current?.setSelectionRange(caret, caret);
  }, [source]);

  useEffect(() => {
    const focus = () => {
      const field = fieldRef.current;
      if (!field || document.activeElement === field) return;
      field.focus();
      const end = field.value.length;
      field.setSelectionRange(end, end);
    };
    focus();
    const id = requestAnimationFrame(focus);
    return () => {
      cancelAnimationFrame(id);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (isImeKey(event.nativeEvent)) return;
    if (event.code === "KeyE" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      const field = event.currentTarget;
      const start = field.selectionStart;
      const end = field.selectionEnd;
      const next = `${source.slice(0, start)}$${source.slice(start, end)}$${source.slice(end)}`;
      apply(next, start + 1);
      return;
    }
    if (event.code === "KeyM" && event.altKey && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
      event.preventDefault();
    }
  };

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = event.clipboardData.getData("text/html");
    if (!html.includes("data-statement-ref")) return;
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const node = parsed.querySelector("[data-statement-ref]");
    if (!(node instanceof HTMLElement)) return;
    const id = node.getAttribute("data-statement-ref") ?? "";
    event.preventDefault();
    const plain = event.clipboardData.getData("text/plain");
    const insertion = `[${plain}](@statement-${id})`;
    const field = event.currentTarget;
    const start = field.selectionStart;
    const next = source.slice(0, start) + insertion + source.slice(field.selectionEnd);
    apply(next, start + insertion.length);
  };

  const note = unreadable(preview) ? (
    <p className={styles.error} data-testid="comment-error">
      {UNREADABLE}
    </p>
  ) : null;

  return (
    <div className={styles.source}>
      <div className={styles.field}>
        <pre className={styles.mirror} aria-hidden="true">
          {highlighted(source, span)}
        </pre>
        <textarea
          ref={fieldRef}
          className={styles.input}
          aria-label={label}
          data-testid="comment-source"
          value={source}
          spellCheck={false}
          onChange={(event) => apply(event.target.value, null)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onSelect={(event) => {
            const field = event.currentTarget;
            const start = field.selectionStart;
            const end = field.selectionEnd;
            setSpan(start === end ? null : { start, end });
          }}
        />
      </div>
      <div className={styles.preview}>
        <CommentBody source={preview} targets={targets} clamp={false} />
        {note}
      </div>
    </div>
  );
}

function stateOf(open: OpenState, note: NoteModel): "idle" | "chosen" | "source" {
  if (!open || open.kind !== note.kind || open.pos !== note.pos || open.index !== note.index) return "idle";
  return open.mode;
}

export function NoteView({
  note,
  open,
  targets,
  column,
  inWindow,
  sourceText,
  onChoose,
  onEdit,
  onOpenLink,
}: {
  note: NoteModel;
  open: OpenState;
  targets: StatementTargets;
  column: Column | null;
  inWindow: boolean;
  sourceText: { current: string };
  onChoose: () => void;
  onEdit: () => void;
  onOpenLink?: (url: string) => void;
}) {
  const state = stateOf(open, note);
  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof Element) {
      const link = target.closest("[data-comment-link]");
      if (link instanceof HTMLElement) {
        const kind = link.dataset.commentLink;
        if (kind === "external" && link.dataset.href) onOpenLink?.(link.dataset.href);
        if (kind === "statement" && link.dataset.id) openStatementTarget(link.dataset.id, event.metaKey ? "new-tab" : "current");
        return;
      }
    }
    if (state === "source") return;
    if (state === "idle") {
      if (inWindow) onEdit();
      else onChoose();
      return;
    }
    onEdit();
  };
  const className = [inWindow ? `${styles.footnote} ${styles.window}` : styles.footnote, note.label !== "" ? styles.marked : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={className}
      data-testid="comment-note"
      data-kind={note.kind}
      data-key={note.key}
      data-order={note.label}
      data-pos={note.pos}
      data-index={note.index}
      data-state={state}
      style={column ? { left: column.left, width: column.width } : undefined}
      onMouseDown={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("textarea, button")) return;
        event.preventDefault();
      }}
      onClick={onClick}
    >
      {note.label !== "" ? <span className={styles.index}>{note.label}</span> : null}
      {state === "source" ? (
        <SourceField initial={note.text} targets={targets} sourceText={sourceText} label={note.kind === "footnote" ? "Footnote" : "Comment"} />
      ) : (
        <div className={note.label !== "" ? styles.markedText : undefined}>
          <CommentBody source={note.text} targets={targets} clamp={!inWindow && state === "idle"} />
        </div>
      )}
    </div>
  );
}
