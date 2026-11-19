/**
 * The comment of a block.
 * A mark in the margin opens the drawing. The chord opens the source.
 * The source is written back on leaving, and that write is one undo step.
 */

import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { MessageSquare } from "lucide-react";
import { Icon } from "phereclus";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react";
import { openStatementTarget } from "../../blocks/statement/reference.ts";
import { readStatementTargets, type StatementTargets } from "../../blocks/statement/targets.ts";
import { blockDom } from "./block-bars.ts";
import {
  commentTokens,
  parseComment,
  type CommentBlock,
  type CommentInline,
  type CommentTokenKind,
} from "./comment-source.ts";
import {
  bindCommentOpen,
  bindCommentSession,
  commentOf,
  writeComment,
  type CommentMode,
} from "./comment.ts";
import { isImeKey } from "./keys.ts";
import { UNREADABLE } from "./math.ts";
import { drawFormula, formulaReads } from "./math-face.ts";
import styles from "./comment-panel.module.scss";

const tokenClass: Record<Exclude<CommentTokenKind, "text">, string> = {
  command: styles.command,
  comment: styles.comment,
  brace: styles.brace,
  number: styles.number,
  field: styles.field,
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
          const name = piece.marked ? `${tone} ${styles.chosen}`.trim() : tone;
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
    const inlines = block.type === "paragraph" ? block.children : block.type === "bullet" || block.type === "ordered" ? block.items.flat() : [];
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
    return (
      <Tag className={styles.bad} data-comment-unreadable="">
        {latex}
      </Tag>
    );
  }
  return display ? <div ref={host as never} /> : <span ref={host as never} />;
}

function Inlines({ children, targets }: { children: readonly CommentInline[]; targets: StatementTargets }) {
  return children.map((inline, index) => {
    if (inline.type === "text") return <span key={index}>{inline.text}</span>;
    if (inline.type === "math") return <Formula key={index} latex={inline.latex} display={false} />;
    if (inline.type === "code") return (
      <code key={index} className={styles.code}>
        {inline.text}
      </code>
    );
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

function CommentBody({ source, targets }: { source: string; targets: StatementTargets }) {
  const blocks: CommentBlock[] = parseComment(source);
  return (
    <div className={styles.reading} data-testid="comment-reading">
      {blocks.map((block, index) => {
        if (block.type === "field") {
          return (
            <p key={index} className={styles.fieldLine}>
              {block.text}
            </p>
          );
        }
        if (block.type === "paragraph") return (
          <p key={index}>
            <Inlines children={block.children} targets={targets} />
          </p>
        );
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

function lengthOf(name: string, fallback: number): number {
  const probe = document.createElement("div");
  probe.style.position = "absolute";
  probe.style.width = `var(${name})`;
  document.documentElement.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width > 0 ? width : fallback;
}

type Placed = { pos: number; top: number; left: number };

function placeMarks(editor: Editor, frame: HTMLElement): Placed[] {
  const frameBox = frame.getBoundingClientRect();
  const step = lengthOf("--sp-1", 4);
  const gap = lengthOf("--sp-2", 8);
  const size = lengthOf("--icon-size", 16);
  const raw: { pos: number; depth: number; top: number; right: number }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (commentOf(node) === "") return;
    const dom = blockDom(editor.view, pos);
    if (!dom) return;
    const box = dom.getBoundingClientRect();
    raw.push({ pos, depth: editor.state.doc.resolve(pos).depth, top: box.top - frameBox.top, right: box.right - frameBox.left });
  });
  raw.sort((left, right) => left.top - right.top || left.depth - right.depth);
  const groups: (typeof raw)[] = [];
  for (const item of raw) {
    const last = groups[groups.length - 1];
    const head = last?.[0];
    if (last && head && Math.abs(head.top - item.top) < 2) last.push(item);
    else groups.push([item]);
  }
  const placed: Placed[] = [];
  for (const group of groups) {
    group.sort((left, right) => left.depth - right.depth);
    const base = Math.min(...group.map((item) => item.right));
    group.forEach((item, index) => {
      placed.push({ pos: item.pos, top: item.top, left: base + gap + index * (size + step) });
    });
  }
  return placed;
}

function CommentMarks({
  editor,
  frame,
  openPos,
  onOpen,
}: {
  editor: Editor;
  frame: RefObject<HTMLDivElement | null>;
  openPos: number | null;
  onOpen: (pos: number) => void;
}) {
  const [marks, setMarks] = useState<Placed[]>([]);
  useEffect(() => {
    const paint = () => {
      if (editor.isDestroyed || frame.current === null) return;
      setMarks(placeMarks(editor, frame.current));
    };
    paint();
    editor.on("transaction", paint);
    const node = frame.current;
    const scroller = node ? scrollParent(node) : null;
    scroller?.addEventListener("scroll", paint, { passive: true });
    window.addEventListener("resize", paint);
    const observer = node ? new ResizeObserver(paint) : null;
    if (node && observer) observer.observe(node);
    return () => {
      editor.off("transaction", paint);
      scroller?.removeEventListener("scroll", paint);
      window.removeEventListener("resize", paint);
      observer?.disconnect();
    };
  }, [editor, frame]);

  return (
    <div className={styles.layer}>
      {marks.map((mark) => (
        <button
          key={mark.pos}
          type="button"
          className={styles.mark}
          data-testid="comment-mark"
          data-pos={mark.pos}
          data-open={openPos === mark.pos ? "true" : undefined}
          aria-label="Comment"
          style={{ top: mark.top, left: mark.left }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onOpen(mark.pos)}
        >
          <Icon icon={MessageSquare} />
        </button>
      ))}
    </div>
  );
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
  const parsed = Number.parseFloat(getComputedStyle(node).getPropertyValue("--sp-1"));
  return Number.isFinite(parsed) ? parsed : 4;
}

function CommentPanel({
  editor,
  pos,
  mode,
  onMode,
  onClose,
  onOpenLink,
}: {
  editor: Editor;
  pos: number;
  mode: CommentMode;
  onMode: (mode: CommentMode) => void;
  onClose: () => void;
  onOpenLink?: (url: string) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const sourceRef = useRef(commentOf(editor.state.doc.nodeAt(pos)));
  const [source, setSource] = useState(sourceRef.current);
  const [preview, setPreview] = useState(sourceRef.current);
  const [span, setSpan] = useState<Span | null>(null);
  const leaving = useRef(false);
  const frame = useRef(0);
  const modeWas = useRef<CommentMode | null>(null);
  const caretRef = useRef<number | null>(null);

  function apply(value: string, caret: number | null) {
    sourceRef.current = value;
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

  function leave(where: "close" | "reading") {
    if (leaving.current) return;
    leaving.current = true;
    bindCommentSession(null);
    cancelAnimationFrame(frame.current);
    setPreview(sourceRef.current);
    writeComment(editor, pos, sourceRef.current);
    if (where === "close" || sourceRef.current.trim() === "") onClose();
    else onMode("reading");
  }

  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    leaving.current = false;
    if (mode !== "source" || modeWas.current === "source") {
      modeWas.current = mode;
      return;
    }
    const value = commentOf(editor.state.doc.nodeAt(pos));
    sourceRef.current = value;
    setSource(value);
    setPreview(value);
    modeWas.current = mode;
    const field = fieldRef.current;
    field?.focus();
    const end = value.length;
    field?.setSelectionRange(end, end);
  }, [editor, mode, pos]);

  useEffect(() => {
    if (mode !== "source") return;
    bindCommentSession({
      commit: () => leaveRef.current("reading"),
      abandon: () => {
        bindCommentSession(null);
        onCloseRef.current();
      },
    });
    return () => bindCommentSession(null);
  }, [mode, pos]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isImeKey(event) || event.key !== "Escape" || mode !== "reading") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [mode, onClose]);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || panelRef.current?.contains(target)) return;
      const mark = target instanceof Element ? target.closest("[data-testid='comment-mark']") : null;
      if (mode === "source") leaveRef.current(mark ? "reading" : "close");
      else if (!mark) onCloseRef.current();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [mode]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = () => {
      const mark = document.querySelector(`[data-testid="comment-mark"][data-pos="${pos}"]`);
      const dom = blockDom(editor.view, pos);
      const anchor = mark instanceof HTMLElement ? mark : dom;
      if (!(anchor instanceof HTMLElement)) return;
      const box = anchor.getBoundingClientRect();
      const rect = mark instanceof HTMLElement ? box : new DOMRect(box.right, box.top, 0, box.height > 0 ? Math.min(box.height, 32) : 32);
      const gap = gapOf(panel);
      const body = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scale-body")) || 17;
      const width = Math.min(body * 24, window.innerWidth - gap * 2);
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
    const dom = blockDom(editor.view, pos);
    const scroller = dom ? scrollParent(dom) : null;
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    if (dom) observer.observe(dom);
    scroller?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      scroller?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [editor, mode, pos, preview, source]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (isImeKey(event.nativeEvent)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      leave("reading");
      return;
    }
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

  const onReadingClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("[data-comment-link]");
    if (link instanceof HTMLElement) {
      const kind = link.dataset.commentLink;
      if (kind === "external" && link.dataset.href) onOpenLink?.(link.dataset.href);
      if (kind === "statement" && link.dataset.id) openStatementTarget(link.dataset.id, event.metaKey ? "new-tab" : "current");
      return;
    }
    onMode("source");
  };

  const targets = readStatementTargets(editor.state);
  const note = mode === "source" && unreadable(preview) ? (
    <p className={styles.note} data-testid="comment-error">
      {UNREADABLE}
    </p>
  ) : null;

  return (
    <div
      ref={panelRef}
      className={styles.panel}
      data-testid="comment-panel"
      data-mode={mode}
      onMouseDown={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("textarea, button")) return;
        event.preventDefault();
      }}
    >
      {mode === "reading" ? (
        <div onClick={onReadingClick}>
          <CommentBody source={commentOf(editor.state.doc.nodeAt(pos))} targets={targets} />
        </div>
      ) : (
        <>
          <div className={styles.blockField}>
            <pre className={styles.mirror} aria-hidden="true">
              {highlighted(source, span)}
            </pre>
            <textarea
              ref={fieldRef}
              className={styles.input}
              aria-label="Comment"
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
          <CommentBody source={preview} targets={targets} />
          {note}
        </>
      )}
    </div>
  );
}

/** The marks and the panel. The frame is the editor's frame, so a mark can sit in the margin. */
export function CommentChrome({
  editor,
  frame,
  onOpenLink,
}: {
  editor: Editor;
  frame: RefObject<HTMLDivElement | null>;
  onOpenLink?: (url: string) => void;
}) {
  const [open, setOpen] = useState<{ pos: number; mode: CommentMode } | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    bindCommentOpen((pos, mode) => setOpen({ pos, mode }));
    return () => bindCommentOpen(null);
  }, []);

  useEffect(() => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      const current = openRef.current;
      if (!current || !transaction.docChanged) return;
      const mapped = transaction.mapping.mapResult(current.pos);
      const node = mapped.deleted ? null : transaction.doc.nodeAt(mapped.pos);
      if (!node || !Object.prototype.hasOwnProperty.call(node.attrs, "comment")) {
        setOpen(null);
        return;
      }
      if (mapped.pos !== current.pos) setOpen({ pos: mapped.pos, mode: current.mode });
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  const node = open ? editor.state.doc.nodeAt(open.pos) : null;
  const shown = open && node && Object.prototype.hasOwnProperty.call(node.attrs, "comment") ? open : null;

  return (
    <>
      <CommentMarks
        editor={editor}
        frame={frame}
        openPos={shown?.pos ?? null}
        onOpen={(pos) => setOpen({ pos, mode: "reading" })}
      />
      {shown ? (
        <CommentPanel
          key={shown.pos}
          editor={editor}
          pos={shown.pos}
          mode={shown.mode}
          onMode={(mode) => setOpen({ pos: shown.pos, mode })}
          onClose={() => setOpen(null)}
          onOpenLink={onOpenLink}
        />
      ) : null}
    </>
  );
}
