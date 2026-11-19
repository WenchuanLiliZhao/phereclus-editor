/**
 * The comments beside the reading.
 * Each comment is a note in the sheet's notes column. A chosen note returns
 * to its line, and its source is written in place. A narrow sheet folds the
 * notes into a window opened from a mark.
 */

import type { Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { MessageSquare } from "lucide-react";
import { Icon, Pop } from "phereclus";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { openStatementTarget } from "../../blocks/statement/reference.ts";
import { readStatementTargets, type StatementTargets } from "../../blocks/statement/targets.ts";
import { blockBarChain, blockDom } from "./block-bars.ts";
import { placeComments, type CommentGaps, type CommentPlaceItem } from "./comment-place.ts";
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
  commentsOf,
  writeComment,
  type CommentMode,
} from "./comment.ts";
import { isImeKey } from "./keys.ts";
import { UNREADABLE } from "./math.ts";
import { drawFormula, formulaReads } from "./math-face.ts";
import styles from "./comment-notes.module.scss";

const tokenClass: Record<Exclude<CommentTokenKind, "text">, string> = {
  command: styles.command,
  comment: styles.comment,
  brace: styles.brace,
  number: styles.number,
  link: styles.target,
};

type OpenState = { pos: number; index: number; mode: CommentMode } | null;

type NoteModel = {
  key: string;
  pos: number;
  index: number;
  text: string;
};

type Column = {
  folded: boolean;
  left: number;
  width: number;
  sameGap: number;
  differentGap: number;
};

type PlacedMark = { pos: number; top: number; left: number };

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

function markClip(reading: HTMLElement) {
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
}: {
  initial: string;
  targets: StatementTargets;
  sourceText: { current: string };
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
      <div className={styles.preview}>
        <CommentBody source={preview} targets={targets} clamp={false} />
        {note}
      </div>
    </div>
  );
}

function stateOf(open: OpenState, pos: number, index: number): "idle" | "chosen" | "source" {
  if (!open || open.pos !== pos || open.index !== index) return "idle";
  return open.mode;
}

function NoteView({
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
  const state = stateOf(open, note.pos, note.index);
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
  const className = inWindow ? `${styles.footnote} ${styles.window}` : styles.footnote;
  return (
    <div
      className={className}
      data-testid="comment-note"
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
      {state === "source" ? (
        <SourceField initial={note.text} targets={targets} sourceText={sourceText} />
      ) : (
        <CommentBody source={note.text} targets={targets} clamp={!inWindow && state === "idle"} />
      )}
    </div>
  );
}

/* The passage a window is opened on.

   The text of that block. A block that holds other blocks gives one line for
   each of them. A formula gives its source. A block with no text gives nothing. */

function passageOf(node: ProseNode | null): string {
  if (!node) return "";
  if (node.type.name === "hardBreak") return "\n";
  if (node.type.name === "inlineMath" || node.type.name === "blockMath") {
    const latex = node.attrs.latex;
    return typeof latex === "string" ? latex.trim() : "";
  }
  if (node.isText) return node.text ?? "";
  if (node.isTextblock) {
    let text = "";
    node.forEach((child) => {
      text += passageOf(child);
    });
    return text.trim();
  }
  const parts: string[] = [];
  node.forEach((child) => {
    const text = passageOf(child).trim();
    if (text) parts.push(text);
  });
  return parts.join("\n");
}

function hasCommentAttr(node: { attrs: object } | null | undefined): boolean {
  return !!node && Object.prototype.hasOwnProperty.call(node.attrs, "comments");
}

/** The block after the transaction, or null when that block is gone. */
function survivingPos(transaction: Transaction, pos: number): number | null {
  const before = transaction.before.nodeAt(pos);
  if (!before) return null;
  const start = transaction.mapping.map(pos, -1);
  const end = transaction.mapping.map(pos + before.nodeSize, 1);
  const node = transaction.doc.nodeAt(start);
  if (!node || start + node.nodeSize !== end) return null;
  return start;
}

function collectNotes(editor: Editor, open: OpenState): NoteModel[] {
  const notes: NoteModel[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!hasCommentAttr(node)) return;
    const comments = commentsOf(node);
    const draft = open?.mode === "source" && open.pos === pos && open.index === comments.length;
    if (comments.length === 0 && !draft) return;
    comments.forEach((text, index) => {
      notes.push({ key: `${pos}:${index}`, pos, index, text });
    });
    if (draft && open) notes.push({ key: `${pos}:${open.index}`, pos, index: open.index, text: "" });
  });
  return notes;
}

function used(host: HTMLElement, name: string): number {
  const probe = document.createElement("div");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.height = "0";
  probe.style.pointerEvents = "none";
  probe.style.width = `var(${name})`;
  host.append(probe);
  const value = probe.getBoundingClientRect().width;
  probe.remove();
  return value;
}

function measureColumn(frame: HTMLElement): Column {
  const sameGap = used(frame, "--sp-2");
  const differentGap = used(frame, "--article-gap");
  const left = used(frame, "--article-width") + differentGap;
  const width = 3 * used(frame, "--article-col") + 2 * differentGap;
  const sheet = frame.closest("[data-sheet]");
  if (!(sheet instanceof HTMLElement)) return { folded: true, left, width, sameGap, differentGap };
  const style = getComputedStyle(sheet);
  const available = sheet.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0);
  const full = used(frame, "--article-grid");
  return { folded: available < full - 0.5, left, width, sameGap, differentGap };
}

function near(left: number, right: number): boolean {
  return Math.abs(left - right) < 0.5;
}

function sameColumn(left: Column, right: Column): boolean {
  return (
    left.folded === right.folded &&
    near(left.left, right.left) &&
    near(left.width, right.width) &&
    near(left.sameGap, right.sameGap) &&
    near(left.differentGap, right.differentGap)
  );
}

/* The marks.

   A narrow sheet draws one mark for a block. The marks take the places of the
   notes: ordered by the line, then by depth, outer block first. A later mark
   moves down until it is clear. The room is the room between notes. */

function placeMarks(editor: Editor, frame: HTMLElement, gaps: CommentGaps): PlacedMark[] {
  const frameBox = frame.getBoundingClientRect();
  const inset = used(frame, "--sp-2");
  const size = used(frame, "--icon-size");
  const items: CommentPlaceItem[] = [];
  const leftOf = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    if (commentsOf(node).length === 0) return;
    const dom = blockDom(editor.view, pos);
    if (!dom) return;
    const box = dom.getBoundingClientRect();
    const key = String(pos);
    items.push({
      key,
      ideal: box.top - frameBox.top,
      height: size,
      group: key,
      depth: editor.state.doc.resolve(pos).depth,
      index: 0,
    });
    leftOf.set(key, box.right - frameBox.left + inset);
  });
  return placeComments(items, gaps, null).map((item) => ({
    pos: Number(item.key),
    top: item.top,
    left: leftOf.get(item.key) ?? inset,
  }));
}

function sameMarks(left: readonly PlacedMark[], right: readonly PlacedMark[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return !!other && item.pos === other.pos && near(item.top, other.top) && near(item.left, other.left);
  });
}

function anchorElement(editor: Editor, pos: number): HTMLElement | null {
  let node = editor.state.doc.nodeAt(pos);
  let at = pos;
  while (node && !node.isTextblock && node.firstChild) {
    node = node.firstChild;
    at += 1;
  }
  if (!node) return null;
  return blockDom(editor.view, at);
}

function lineBox(style: CSSStyleDeclaration): { fontSize: number; lineHeight: number } {
  const fontSize = Number.parseFloat(style.fontSize) || 0;
  const raw = Number.parseFloat(style.lineHeight);
  return { fontSize, lineHeight: Number.isFinite(raw) ? raw : fontSize * 1.2 };
}

function textTop(element: HTMLElement): number {
  const style = getComputedStyle(element);
  const { fontSize, lineHeight } = lineBox(style);
  const box = element.getBoundingClientRect();
  const pad = Number.parseFloat(style.paddingTop) || 0;
  const border = Number.parseFloat(style.borderTopWidth) || 0;
  return box.top + border + pad + (lineHeight - fontSize) / 2;
}

function textOffset(note: HTMLElement): number {
  const style = getComputedStyle(note);
  const { fontSize, lineHeight } = lineBox(style);
  return (Number.parseFloat(style.paddingTop) || 0) + (lineHeight - fontSize) / 2;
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

function depthOf(editor: Editor, pos: number): number {
  return blockBarChain(editor.state.doc, pos + 1).find((bar) => bar.pos === pos)?.depth ?? 0;
}

/** The notes, the marks, and the window. The frame is the editor's frame. */
export function CommentNotes({
  editor,
  frame,
  onOpenLink,
  onChosen,
}: {
  editor: Editor;
  frame: RefObject<HTMLDivElement | null>;
  onOpenLink?: (url: string) => void;
  onChosen: (pos: number | null) => void;
}) {
  const [open, setOpen] = useState<OpenState>(null);
  const [geometry, setGeometry] = useState<Column | null>(null);
  const [marks, setMarks] = useState<PlacedMark[]>([]);
  const [windowPos, setWindowPos] = useState<number | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;
  const windowRef = useRef(windowPos);
  windowRef.current = windowPos;
  const sourceText = useRef("");
  const suppressKey = useRef<string | null>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const placeRef = useRef(() => {});
  const finishRef = useRef<(where: "chosen" | "close") => void>(() => {});

  finishRef.current = (where) => {
    const current = openRef.current;
    if (!current) return;
    const text = sourceText.current;
    if (current.mode === "source") writeComment(editor, current.pos, current.index, text);
    const latest = openRef.current;
    if (!latest || where === "close" || text.trim() === "") {
      openRef.current = null;
      setOpen(null);
      return;
    }
    const next = { pos: latest.pos, index: latest.index, mode: "chosen" as const };
    openRef.current = next;
    setOpen(next);
  };

  const notes = collectNotes(editor, open);
  const targets = readStatementTargets(editor.state);
  const folded = geometry?.folded ?? false;
  const windowBlock = folded && (open !== null || windowPos !== null) ? (open?.pos ?? windowPos) : null;
  const windowNotes = windowBlock === null ? [] : notes.filter((note) => note.pos === windowBlock);

  useLayoutEffect(() => {
    onChosen(open?.pos ?? null);
  }, [onChosen, open?.pos]);

  useEffect(() => {
    bindCommentOpen((pos, index, mode) => {
      const next = { pos, index, mode };
      openRef.current = next;
      setOpen(next);
      if (geometryRef.current?.folded) setWindowPos(pos);
    });
    return () => bindCommentOpen(null);
  }, []);

  useEffect(() => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return;
      const current = openRef.current;
      if (current) {
        const pos = survivingPos(transaction, current.pos);
        const node = pos === null ? null : transaction.doc.nodeAt(pos);
        const length = commentsOf(node).length;
        if (pos === null || !hasCommentAttr(node) || current.index > length || (current.index === length && current.mode !== "source")) {
          openRef.current = null;
          setOpen(null);
        } else if (pos !== current.pos) {
          const next = { ...current, pos };
          openRef.current = next;
          setOpen(next);
        }
      }
      const windowAt = windowRef.current;
      if (windowAt === null) return;
      const pos = survivingPos(transaction, windowAt);
      const node = pos === null ? null : transaction.doc.nodeAt(pos);
      if (pos === null || !hasCommentAttr(node)) {
        windowRef.current = null;
        setWindowPos(null);
      } else if (pos !== windowAt) {
        windowRef.current = pos;
        setWindowPos(pos);
      }
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  useEffect(() => {
    if (open?.mode !== "source") return;
    bindCommentSession({
      commit: () => finishRef.current("chosen"),
      abandon: () => {
        openRef.current = null;
        setOpen(null);
      },
    });
    return () => bindCommentSession(null);
  }, [open?.index, open?.mode, open?.pos]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isImeKey(event) || event.key !== "Escape") return;
      const current = openRef.current;
      if (!current) return;
      event.preventDefault();
      event.stopPropagation();
      if (current.mode === "source") finishRef.current("chosen");
      else {
        openRef.current = null;
        setOpen(null);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const current = openRef.current;
      if (!current) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      const host = document.querySelector(
        `[data-testid="comment-note"][data-pos="${current.pos}"][data-index="${current.index}"]`,
      );
      if (host?.contains(target)) return;
      const element = target instanceof Element ? target : target.parentElement;
      const link = element?.closest("[data-comment-link]");
      const note = element?.closest("[data-testid='comment-note']");
      if (current.mode === "source") {
        writeComment(editor, current.pos, current.index, sourceText.current);
        if (link || !(note instanceof HTMLElement)) {
          openRef.current = null;
          setOpen(null);
          return;
        }
        const pos = Number(note.dataset.pos);
        const index = Number(note.dataset.index);
        suppressKey.current = `${pos}:${index}`;
        const next = { pos, index, mode: "chosen" as const };
        openRef.current = next;
        setOpen(next);
        return;
      }
      if (!(note instanceof HTMLElement)) {
        openRef.current = null;
        setOpen(null);
      }
    };
    const onClick = () => {
      suppressKey.current = null;
    };
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("click", onClick);
    };
  }, [editor]);

  placeRef.current = () => {
    const frameEl = frame.current;
    if (!frameEl || editor.isDestroyed) return;
    const next = measureColumn(frameEl);
    const previous = geometryRef.current;
    if (!previous || !sameColumn(previous, next)) {
      geometryRef.current = next;
      setGeometry(next);
    }
    if (next.folded) {
      if (frameEl.style.minHeight !== "") frameEl.style.minHeight = "";
      const placed = placeMarks(editor, frameEl, { same: next.sameGap, different: next.differentGap });
      setMarks((current) => (sameMarks(current, placed) ? current : placed));
      return;
    }
    setMarks((current) => (current.length === 0 ? current : []));
    const layer = layerRef.current;
    if (!layer) return;
    const nodes = Array.from(layer.querySelectorAll<HTMLElement>("[data-testid='comment-note']"));
    const layerTop = layer.getBoundingClientRect().top;
    const items = [];
    for (const node of nodes) {
      const pos = Number(node.dataset.pos);
      const index = Number(node.dataset.index);
      const reading = node.querySelector<HTMLElement>("[data-reading]");
      if (reading) markClip(reading);
      const anchor = anchorElement(editor, pos);
      if (!anchor || !Number.isFinite(pos) || !Number.isFinite(index)) continue;
      const ideal = textTop(anchor) - textOffset(node) - layerTop;
      items.push({
        key: `${pos}:${index}`,
        ideal,
        height: node.offsetHeight,
        group: String(pos),
        depth: depthOf(editor, pos),
        index,
        node,
      });
    }
    const current = openRef.current;
    const chosen = current ? `${current.pos}:${current.index}` : null;
    const placed = placeComments(items, { same: next.sameGap, different: next.differentGap }, chosen);
    const byKey = new Map(placed.map((item) => [item.key, item.top]));
    let end = 0;
    for (const item of items) {
      const top = byKey.get(item.key);
      if (top === undefined) continue;
      item.node.style.top = `${top}px`;
      item.node.dataset.ideal = String(item.ideal);
      end = Math.max(end, top + item.node.offsetHeight);
    }
    const min = nodes.length === 0 ? "" : `${Math.ceil(end)}px`;
    if (frameEl.style.minHeight !== min) frameEl.style.minHeight = min;
    if (nodes.length > 0 && !layer.dataset.placed) {
      requestAnimationFrame(() => {
        layer.dataset.placed = "true";
      });
    }
  };

  useLayoutEffect(() => {
    placeRef.current();
  });

  const signature = notes.map((note) => note.key).join(",");
  useEffect(() => {
    const frameEl = frame.current;
    if (!frameEl) return;
    let id = 0;
    const schedule = () => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => {
        id = 0;
        placeRef.current();
      });
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(editor.view.dom);
    observer.observe(frameEl);
    for (const note of Array.from(frameEl.querySelectorAll("[data-testid='comment-note']"))) observer.observe(note);
    editor.on("transaction", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    const scroller = scrollParent(frameEl);
    scroller?.addEventListener("scroll", schedule, { passive: true });
    void document.fonts?.ready.then(schedule);
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      editor.off("transaction", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      scroller?.removeEventListener("scroll", schedule);
    };
  }, [editor, frame, geometry?.folded, signature]);

  useEffect(() => {
    const frameEl = frame.current;
    return () => {
      if (frameEl) frameEl.style.minHeight = "";
    };
  }, [frame]);

  function closeWindow() {
    if (openRef.current?.mode === "source") writeComment(editor, openRef.current.pos, openRef.current.index, sourceText.current);
    openRef.current = null;
    windowRef.current = null;
    setOpen(null);
    setWindowPos(null);
  }

  function openWindow(pos: number) {
    if (openRef.current?.mode === "source") writeComment(editor, openRef.current.pos, openRef.current.index, sourceText.current);
    openRef.current = null;
    windowRef.current = pos;
    setOpen(null);
    setWindowPos(pos);
  }

  const rendered = folded ? windowNotes : notes;
  const column = folded ? null : geometry;
  const subject = windowBlock === null ? "" : passageOf(editor.state.doc.nodeAt(windowBlock));

  return (
    <>
      {geometry?.folded ? (
        <div className={styles.layer}>
          {marks.map((mark) => (
            <button
              key={mark.pos}
              type="button"
              className={styles.mark}
              data-testid="comment-mark"
              data-pos={mark.pos}
              data-open={windowBlock === mark.pos ? "true" : undefined}
              aria-label="Comments"
              style={{ top: mark.top, left: mark.left }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => openWindow(mark.pos)}
            >
              <Icon icon={MessageSquare} />
            </button>
          ))}
        </div>
      ) : null}
      {geometry && !geometry.folded ? (
        <div ref={layerRef} className={styles.layer}>
          {rendered.map((note) => (
            <NoteView
              key={note.key}
              note={note}
              open={open}
              targets={targets}
              column={column}
              inWindow={false}
              sourceText={sourceText}
              onOpenLink={onOpenLink}
              onChoose={() => {
                if (suppressKey.current === note.key) return;
                const next = { pos: note.pos, index: note.index, mode: "chosen" as const };
                openRef.current = next;
                setOpen(next);
              }}
              onEdit={() => {
                if (suppressKey.current === note.key) return;
                const next = { pos: note.pos, index: note.index, mode: "source" as const };
                openRef.current = next;
                setOpen(next);
              }}
            />
          ))}
        </div>
      ) : null}
      {windowBlock !== null ? (
        <Pop open label="Comments" onClose={closeWindow}>
          <div data-testid="comment-window">
            {subject ? (
              <p className={styles.subject} data-testid="comment-subject">
                {subject}
              </p>
            ) : null}
            {windowNotes.map((note) => (
              <NoteView
                key={note.key}
                note={note}
                open={open}
                targets={targets}
                column={null}
                inWindow
                sourceText={sourceText}
                onOpenLink={onOpenLink}
                onChoose={() => {
                  if (suppressKey.current === note.key) return;
                  const next = { pos: note.pos, index: note.index, mode: "chosen" as const };
                  openRef.current = next;
                  setOpen(next);
                }}
                onEdit={() => {
                  if (suppressKey.current === note.key) return;
                  const next = { pos: note.pos, index: note.index, mode: "source" as const };
                  openRef.current = next;
                  setOpen(next);
                }}
              />
            ))}
          </div>
        </Pop>
      ) : null}
    </>
  );
}
