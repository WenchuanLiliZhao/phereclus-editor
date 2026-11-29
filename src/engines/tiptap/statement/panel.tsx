/**
 * The menu of a statement.
 * It edits the name and the aliases, and copies a reference in the full form.
 * Each field shows its name. The block opens it through a slot, and Enter on
 * a selected statement opens it too.
 */

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, type EditorState } from "@tiptap/pm/state";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { commitTags, Tags } from "../../../components/tags";
import { bindStatementPanel, readStatementNumbers } from "../../../blocks/statement/numbers.ts";
import { aliasesOf, readStatementTargets } from "../../../blocks/statement/targets.ts";
import { environmentWord } from "../../../notation/notation.ts";
import { gapOf, isImeKey, scrollParent } from "../shared/dom.ts";
import { replaceTitle, titleText } from "../shared/title.ts";
import styles from "./panel.module.scss";

function knownKind(value: unknown): value is string {
  return typeof value === "string" && environmentWord(value) !== "";
}

function sameAliases(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

/** The aliases in a draft, joined onto the words already committed. */
export function aliasesFromField(value: string): string[] {
  return commitTags([], value);
}

/**
 * Writes the field back when the aliases differ.
 * The schema default is one shared array, so this passes a new array and
 * does not mutate the node's list. An unchanged field dispatches nothing.
 * The history group is closed first, so the write is its own undo step.
 */
export function writeStatementAliases(
  editor: Editor,
  statementPos: number,
  tags: readonly string[],
  draft = "",
): boolean {
  const node = editor.state.doc.nodeAt(statementPos);
  if (!node || node.type.name !== "statement") return false;
  const next = commitTags(tags, draft);
  if (sameAliases(aliasesOf(node.attrs.aliases), next)) return false;
  const tr = closeHistory(editor.state.tr);
  tr.setNodeMarkup(statementPos, undefined, { ...node.attrs, aliases: [...next] });
  editor.view.dispatch(tr);
  return true;
}

/**
 * Writes the name and the aliases when either differs.
 * One history group holds both, so one undo restores the menu.
 */
export function writeStatementMenu(
  editor: Editor,
  statementPos: number,
  title: string,
  tags: readonly string[],
  draft = "",
): boolean {
  const node = editor.state.doc.nodeAt(statementPos);
  if (!node || node.type.name !== "statement") return false;
  const next = commitTags(tags, draft);
  const aliasSame = sameAliases(aliasesOf(node.attrs.aliases), next);
  const titleSame = titleText(node) === title;
  if (aliasSame && titleSame) return false;
  let tr = closeHistory(editor.state.tr);
  if (!titleSame) tr = replaceTitle(tr, statementPos, title);
  if (!aliasSame) {
    const live = tr.doc.nodeAt(statementPos);
    if (!live) return false;
    tr = tr.setNodeMarkup(statementPos, undefined, { ...live.attrs, aliases: [...next] });
  }
  editor.view.dispatch(tr);
  return true;
}

/** The full-form reference the schema parses. `&`, `<`, `>`, and `"` in the id are escaped. */
export function referenceHtml(id: string): string {
  const escaped = id
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  return `<span data-statement-ref="${escaped}"></span>`;
}

/**
 * The text the head draws for the full form.
 * A published target supplies the numeral. When that target is missing, the
 * host's numerals do. When there is no numeral, the text is the kind word.
 * The result is null when the node is not a statement of a known kind.
 */
export function referencePlain(state: EditorState, node: ProseNode): string | null {
  if (node.type.name !== "statement" || !knownKind(node.attrs.kind)) return null;
  const label = environmentWord(node.attrs.kind);
  const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
  if (id === "") return label;
  const targets = readStatementTargets(state);
  const numeral = targets.has(id) ? targets.get(id)?.numeral : readStatementNumbers(state).get(id);
  if (numeral) return `${label} ${numeral}`;
  return label;
}

/** Enter and Escape leave the panel. A composing Enter, including the 229 follow-up, does not. */
export function leavesOnPanelKey(event: KeyboardEvent): boolean {
  if (isImeKey(event)) return false;
  return event.key === "Enter" || event.key === "Escape";
}

function headElement(editor: Editor, statementPos: number): HTMLElement | null {
  if (editor.isDestroyed) return null;
  const dom = editor.view.nodeDOM(statementPos);
  if (!(dom instanceof HTMLElement)) return null;
  const head = dom.querySelector("[data-testid='statement-head']");
  return head instanceof HTMLElement ? head : null;
}

function openingNode(editor: Editor, pos: number): ProseNode | null {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== "statement") return null;
  return node;
}

function StatementPanel({ editor, pos, onClose }: { editor: Editor; pos: number; onClose: () => void }) {
  const opened = openingNode(editor, pos);
  const [title, setTitle] = useState(() => (opened ? titleText(opened) : ""));
  const [tags, setTags] = useState<readonly string[]>(() => (opened ? aliasesOf(opened.attrs.aliases) : []));
  const [draft, setDraft] = useState("");
  const titleRef = useRef(title);
  titleRef.current = title;
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const leave = () => {
    writeStatementMenu(editor, pos, titleRef.current, tagsRef.current, draftRef.current);
    onCloseRef.current();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const focus = () => {
      // A field of the panel that already holds the focus keeps it; a frame can arrive after the reader has moved on.
      if (panelRef.current?.contains(document.activeElement)) return;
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
      observer?.disconnect();
      scroller?.removeEventListener("scroll", place);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [editor, pos]);

  const onNameKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!leavesOnPanelKey(event.nativeEvent)) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!leavesOnPanelKey(event.nativeEvent)) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  };

  const onCopy = () => {
    writeStatementMenu(editor, pos, titleRef.current, tagsRef.current, draftRef.current);
    const live = editor.state.doc.nodeAt(pos);
    const plain = live ? referencePlain(editor.state, live) : null;
    const id = live && typeof live.attrs.id === "string" ? live.attrs.id : "";
    const close = () => onCloseRef.current();
    if (!live || plain === null) {
      close();
      return;
    }
    const html = referenceHtml(id);
    const clipboard = navigator.clipboard;
    if (!clipboard?.write) {
      close();
      return;
    }
    let pending: Promise<void>;
    try {
      pending = clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
    } catch {
      close();
      return;
    }
    void pending.finally(close);
  };

  return (
    <div
      ref={panelRef}
      className={styles.panel}
      data-testid="statement-panel"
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
          onKeyDown={onNameKeyDown}
        />
      </label>
      <div className={styles.field}>
        <span className={styles.key}>Aliases</span>
        <Tags
          edge="none"
          label="Aliases"
          value={tags}
          draft={draft}
          onChange={(next, word) => {
            setTags(next);
            setDraft(word);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <button type="button" className={styles.copy} onClick={onCopy}>
        Copy reference
      </button>
    </div>
  );
}

export function StatementPanelHost({ editor }: { editor: Editor | null }) {
  const [pos, setPos] = useState<number | null>(null);
  const editorRef = useRef(editor);
  editorRef.current = editor;

  useEffect(() => {
    bindStatementPanel((view, statementPos) => {
      const current = editorRef.current;
      if (!current || current.isDestroyed || view !== current.view) return;
      setPos(statementPos);
    });
    return () => {
      bindStatementPanel(null);
    };
  }, []);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isImeKey(event) || event.key !== "Enter") return;
      const selection = editor.state.selection;
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== "statement") return;
      event.preventDefault();
      event.stopPropagation();
      setPos(selection.from);
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]);

  if (!editor || editor.isDestroyed || pos === null) return null;
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== "statement") return null;
  return <StatementPanel key={pos} editor={editor} pos={pos} onClose={() => setPos(null)} />;
}
