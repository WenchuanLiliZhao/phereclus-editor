/**
 * The panel of an ordered list.
 * It edits the label, the face, the start, and the mark of one item.
 * A pointer on a mark opens it, and so does Enter on a selected list.
 * A bullet list has no panel. Its mark is the mark of that depth in a markdown list.
 */

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Button, Dropdown } from "phereclus";
import { levelAt, listLabels, spellLabel, type ListFont } from "../../notation/lists.ts";
import { isImeKey } from "./keys.ts";
import styles from "./list-panel.module.scss";

type Target = { list: number; item: number };

const ORDERED_PRESETS: { key: string; label: string; template: string | null }[] = [
  { key: "default", label: "Default", template: null },
  { key: "1.", label: "1.", template: "1." },
  { key: "1)", label: "1)", template: "1)" },
  { key: "(1)", label: "(1)", template: "(1)" },
  { key: "a.", label: "a.", template: "a." },
  { key: "(a)", label: "(a)", template: "(a)" },
  { key: "A.", label: "A.", template: "A." },
  { key: "i.", label: "i.", template: "i." },
  { key: "(i)", label: "(i)", template: "(i)" },
  { key: "I.", label: "I.", template: "I." },
  { key: "P1.", label: "P1.", template: "P1." },
];

const FONTS: { key: string; label: string; font: ListFont | null }[] = [
  { key: "text", label: "As the text", font: null },
  { key: "upright", label: "Upright", font: "upright" },
  { key: "bold", label: "Bold", font: "bold" },
  { key: "italic", label: "Italic", font: "italic" },
];

function textAttr(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function fontOf(value: unknown): ListFont | null {
  if (value === "upright" || value === "bold" || value === "italic") return value;
  return null;
}

function startOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 1;
}

function leavesOnPanelKey(event: KeyboardEvent): boolean {
  if (isImeKey(event)) return false;
  return event.key === "Enter" || event.key === "Escape";
}

function gapOf(node: HTMLElement): number {
  const parsed = Number.parseFloat(getComputedStyle(node).getPropertyValue("--sp-1"));
  return Number.isFinite(parsed) ? parsed : 4;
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

function depthOf(doc: ProseNode, listPos: number, kind: string): number {
  const at = doc.resolve(listPos);
  let depth = 1;
  for (let index = at.depth; index > 0; index -= 1) {
    if (at.node(index).type.name === kind) depth += 1;
  }
  return depth;
}

function writeAttrs(editor: Editor, pos: number, attrs: Record<string, unknown>): void {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return;
  const next = { ...node.attrs, ...attrs };
  const changed = Object.keys(attrs).some((name) => next[name] !== node.attrs[name]);
  if (!changed) return;
  const tr = closeHistory(editor.state.tr);
  tr.setNodeMarkup(pos, undefined, next);
  editor.view.dispatch(tr);
}

function firstItem(doc: ProseNode, listPos: number): number | null {
  const list = doc.nodeAt(listPos);
  if (!list) return null;
  let found: number | null = null;
  list.forEach((child, offset) => {
    if (found !== null || child.type.name !== "listItem") return;
    found = listPos + 1 + offset;
  });
  return found;
}

function targetFromMark(view: EditorView, event: MouseEvent): Target | null {
  if (!(event.target instanceof Node) || !view.dom.contains(event.target)) return null;
  let best: { target: Target; area: number } | null = null;
  for (const li of Array.from(view.dom.querySelectorAll("li"))) {
    if (!(li instanceof HTMLElement)) continue;
    const parent = li.parentElement;
    if (!(parent instanceof HTMLElement) || (parent.tagName !== "OL" && parent.tagName !== "UL")) continue;
    if (parent.getAttribute("data-type") === "taskList") continue;
    const rect = li.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientY > rect.bottom) continue;
    if (event.clientX < parentRect.left || event.clientX >= rect.left) continue;
    const probed = view.posAtDOM(li, 0);
    const at = view.state.doc.resolve(Math.max(0, Math.min(probed, view.state.doc.content.size)));
    for (let depth = at.depth; depth > 1; depth -= 1) {
      if (at.node(depth).type.name !== "listItem") continue;
      if (at.node(depth - 1).type.name !== "orderedList") continue;
      const item = at.before(depth);
      const list = at.before(depth - 1);
      const area = rect.width * rect.height;
      if (!best || area < best.area) best = { target: { list, item }, area };
      break;
    }
  }
  return best?.target ?? null;
}

function ListPanel({
  editor,
  listPos,
  itemPos,
  onClose,
}: {
  editor: Editor;
  listPos: number;
  itemPos: number | null;
  onClose: () => void;
}) {
  const list = editor.state.doc.nodeAt(listPos);
  const depth = list ? depthOf(editor.state.doc, listPos, "orderedList") : 1;
  const labels = listLabels();
  const fallback = levelAt(labels.enumerate, depth).label;
  const storedLabel = textAttr(list?.attrs.label);
  const storedFont = fontOf(list?.attrs.font);
  const storedStart = startOf(list?.attrs.start);
  const resumed = list?.attrs.resume === true;
  const item = itemPos === null ? null : editor.state.doc.nodeAt(itemPos);
  const storedItem = textAttr(item?.attrs.label);

  const [labelDraft, setLabelDraft] = useState<string | null>(null);
  const [startDraft, setStartDraft] = useState<string | null>(null);
  const [itemDraft, setItemDraft] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const labelRef = useRef(labelDraft);
  const startRef = useRef(startDraft);
  const itemRef = useRef(itemDraft);
  labelRef.current = labelDraft;
  startRef.current = startDraft;
  itemRef.current = itemDraft;
  const panelRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const refresh = () => setRevision((value) => value + 1);
  void revision;

  const commit = () => {
    const current = editor.state.doc.nodeAt(listPos);
    if (!current) return;
    const level = levelAt(listLabels().enumerate, depthOf(editor.state.doc, listPos, "orderedList")).label;
    if (labelRef.current !== null) {
      const raw = labelRef.current.trim();
      writeAttrs(editor, listPos, { label: raw === "" || raw === level ? null : raw });
    }
    if (startRef.current !== null) {
      const parsed = Number(startRef.current);
      if (Number.isInteger(parsed) && parsed >= 0) writeAttrs(editor, listPos, { start: parsed });
    }
    if (itemPos !== null && itemRef.current !== null) {
      const raw = itemRef.current.trim();
      writeAttrs(editor, itemPos, { label: raw === "" ? null : raw });
    }
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const leave = () => {
    commitRef.current();
    onCloseRef.current();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.focus();
    const end = field.value.length;
    field.setSelectionRange(end, end);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const panel = panelRef.current;
      if (panel && panel.contains(target)) return;
      if (target instanceof Element && target.closest("[role='menu']")) return;
      leaveRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = () => {
      const anchor = editor.view.nodeDOM(listPos);
      if (!(anchor instanceof HTMLElement)) {
        panel.classList.add(styles.away);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const scroller = scrollParent(anchor);
      const port = scroller?.getBoundingClientRect();
      const visible = port ? rect.bottom > port.top && rect.top < port.bottom : rect.bottom > 0 && rect.top < window.innerHeight;
      panel.classList.toggle(styles.away, !visible);
      const gap = gapOf(panel);
      const width = panel.offsetWidth;
      const maxLeft = Math.max(gap, window.innerWidth - width - gap);
      panel.style.left = `${Math.min(Math.max(rect.left, gap), maxLeft)}px`;
      const height = panel.offsetHeight;
      const below = window.innerHeight - rect.bottom - gap >= rect.top - gap;
      panel.style.top = `${below ? rect.bottom + gap : Math.max(gap, rect.top - gap - height)}px`;
    };
    place();
    const anchor = editor.view.nodeDOM(listPos);
    const scroller = anchor instanceof HTMLElement ? scrollParent(anchor) : null;
    const observer = new ResizeObserver(place);
    if (anchor instanceof HTMLElement) observer.observe(anchor);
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
  }, [editor, listPos]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!leavesOnPanelKey(event.nativeEvent)) return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  };

  const shownLabel = labelDraft ?? storedLabel ?? "";
  const previewSource = shownLabel.trim() === "" ? fallback : shownLabel;
  const preview = [1, 2, 3].map((value) => spellLabel(previewSource, value)).join(" ");
  const presetKey = storedLabel === null ? "default" : (ORDERED_PRESETS.find((preset) => preset.template === storedLabel)?.key ?? "");

  return (
    <div
      ref={panelRef}
      className={styles.panel}
      data-testid="list-panel"
      onMouseDown={(event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("input, button")) return;
        event.preventDefault();
      }}
    >
      <label className={styles.field}>
        <span className={styles.name}>Label</span>
        <Dropdown
          size="medium"
          items={ORDERED_PRESETS.map((preset) => ({
            key: preset.key,
            label: preset.label,
            selected: preset.key === presetKey,
            onSelect: () => {
              setLabelDraft(null);
              writeAttrs(editor, listPos, { label: preset.template });
              refresh();
            },
          }))}
          trigger={
            <Button type="button" variant="outlined" size="medium" aria-label="List label preset">
              {ORDERED_PRESETS.find((preset) => preset.key === presetKey)?.label ?? "Custom"}
            </Button>
          }
        />
        {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
        <input
          ref={fieldRef}
          className={styles.text}
          type="text"
          aria-label="List label"
          value={shownLabel}
          placeholder={fallback}
          onChange={(event) => setLabelDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <p className={styles.preview}>{preview}</p>
      </label>
      <label className={styles.field}>
        <span className={styles.name}>Font</span>
        <Dropdown
          size="medium"
          items={FONTS.map((row) => ({
            key: row.key,
            label: row.label,
            selected: row.font === storedFont,
            onSelect: () => {
              writeAttrs(editor, listPos, { font: row.font });
              refresh();
            },
          }))}
          trigger={
            <Button type="button" variant="outlined" size="medium" aria-label="List font">
              {FONTS.find((row) => row.font === storedFont)?.label ?? "As the text"}
            </Button>
          }
        />
      </label>
      <label className={styles.field}>
        <span className={styles.name}>Start at</span>
        {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
        <input
          className={styles.text}
          type="text"
          inputMode="numeric"
          aria-label="Start at"
          disabled={resumed}
          value={startDraft ?? String(storedStart)}
          onChange={(event) => setStartDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </label>
      <label className={styles.check}>
        {/* Departs from the spec. The package exports no checkbox, so this control is a native checkbox. A rule inside the spec would use a control the package exports. */}
        <input
          type="checkbox"
          aria-label="Continue the previous list"
          checked={resumed}
          onChange={(event) => {
            writeAttrs(editor, listPos, { resume: event.target.checked });
            refresh();
          }}
        />
        Continue the previous list
      </label>
      {itemPos !== null ? (
        <label className={styles.field}>
          <span className={styles.name}>This item</span>
          {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
          <input
            className={styles.text}
            type="text"
            aria-label="This item"
            value={itemDraft ?? storedItem ?? ""}
            placeholder="Numbered"
            onChange={(event) => setItemDraft(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>
      ) : null}
    </div>
  );
}

/** The panel, mounted beside the editor. It opens from a mark or from Enter on a selected list. */
export function ListPanelHost({ editor }: { editor: Editor | null }) {
  const [target, setTarget] = useState<Target | null>(null);
  const editorRef = useRef(editor);
  editorRef.current = editor;

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const onPointerDown = (event: PointerEvent) => {
      if (editor.isDestroyed) return;
      if (!(event.target instanceof Node) || !editor.view.dom.contains(event.target)) return;
      const found = targetFromMark(editor.view, event);
      if (!found) return;
      // A pointer in the margin is claimed by the marquee, which stops it before the editor receives it.
      event.preventDefault();
      event.stopImmediatePropagation();
      setTarget(found);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isImeKey(event) || event.key !== "Enter") return;
      const selection = editor.state.selection;
      if (!(selection instanceof NodeSelection)) return;
      const name = selection.node.type.name;
      if (name !== "orderedList") return;
      const item = firstItem(editor.state.doc, selection.from);
      if (item === null) return;
      event.preventDefault();
      event.stopPropagation();
      setTarget({ list: selection.from, item });
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      editor.view.dom.removeEventListener("keydown", onKeyDown, true);
    };
  }, [editor]);

  if (!editor || editor.isDestroyed || target === null) return null;
  const list = editor.state.doc.nodeAt(target.list);
  if (!list || list.type.name !== "orderedList") return null;
  const item = editor.state.doc.nodeAt(target.item);
  return (
    <ListPanel
      key={`${target.list}:${target.item}`}
      editor={editor}
      listPos={target.list}
      itemPos={item?.type.name === "listItem" ? target.item : null}
      onClose={() => setTarget(null)}
    />
  );
}
