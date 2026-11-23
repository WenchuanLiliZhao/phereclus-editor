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
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { readStatementTargets } from "../../../blocks/statement/targets.ts";
import { placeComments } from "./place.ts";
import { bindCommentOpen, bindCommentSession, commentsOf, writeComment } from "./index.ts";
import { isImeKey, scrollParent } from "../shared/dom.ts";
import styles from "./notes.module.scss";

import { markClip, NoteView } from "./note.tsx";
import { anchorElement, collectNotes, depthOf, hasCommentAttr, measureColumn, placeMarks, sameColumn, sameMarks, textOffset, textTop, type Column, type OpenState, type PlacedMark } from "./layout.ts";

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
