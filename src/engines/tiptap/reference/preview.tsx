/**
 * The preview of a reference.
 * A pointer that rests on a reference opens, after a delay, the statement or
 * the page it names, drawn as the reading draws it and not editable. The row
 * the keys or the pointer are on in the reference menu is drawn the same way
 * beside the menu. The host supplies the document, so the editor reads no
 * other page itself.
 */

import type { Editor, JSONContent } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { publishPageTargets, readPageTargets } from "../../../blocks/page-ref/targets.ts";
import { publishStatementNumbers } from "../../../blocks/statement/index.ts";
import { publishStatementTargets, readStatementTargets } from "../../../blocks/statement/targets.ts";
import type { DocNode } from "../../../document/node.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { gapOf } from "../shared/dom.ts";
import styles from "./preview.module.scss";

/* The timing. */

/** How long the pointer rests on a reference before the preview opens, in milliseconds. */
export const PREVIEW_DELAY = 500;

/** How long the preview waits for the pointer to cross from the reference into it, in milliseconds. */
const CROSSING = 200;

/* What the host is asked for. */

export type ReferenceAim = { kind: "statement" | "page"; id: string };

/** The document to show, and the statement numbers its heads are spelled with. */
export type ReferencePreview = { doc: DocNode; statementNumbers: ReadonlyMap<string, string> };

export type PreviewOf = (aim: ReferenceAim) => ReferencePreview | null;

const referenceSelector = "[data-statement-ref], [data-page-ref]";

/** The reference a node of the reading belongs to, when it names a target the index holds. */
function referenceSpan(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const span = target.closest(referenceSelector);
  if (!(span instanceof HTMLElement) || span.hasAttribute("data-missing")) return null;
  return span;
}

/** The view writes the target id on the span it draws. */
function aimOf(span: HTMLElement): ReferenceAim | null {
  const statement = span.getAttribute("data-statement-ref");
  if (statement) return { kind: "statement", id: statement };
  const page = span.getAttribute("data-page-ref");
  if (page) return { kind: "page", id: page };
  return null;
}

/* The width. */

/**
 * The preview is as wide as a paragraph of the reading it stands in, with the
 * inset and the edge of the panel, so its lines break where the page breaks
 * them and a displayed formula fits as it fits there. A reading with no
 * paragraph gives thirty body steps.
 */
function panelWidth(host: Editor | null, panel: HTMLElement, body: number): number {
  const paragraph = host?.view.dom.querySelector(":scope > p");
  const measure = paragraph instanceof HTMLElement ? paragraph.getBoundingClientRect().width : 0;
  const style = getComputedStyle(panel);
  const frame =
    Number.parseFloat(style.paddingLeft) +
    Number.parseFloat(style.paddingRight) +
    Number.parseFloat(style.borderLeftWidth) +
    Number.parseFloat(style.borderRightWidth);
  return (measure > 0 ? measure : 30 * body) + frame;
}

/* The host. */

type Shown = { span: HTMLElement; preview: ReferencePreview };

export function ReferencePreviewHost({ editor, previewOf }: { editor: Editor | null; previewOf?: PreviewOf }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const previewOfRef = useRef(previewOf);
  previewOfRef.current = previewOf;
  const panelRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef<Shown | null>(null);
  shownRef.current = shown;
  const opening = useRef<{ span: HTMLElement; timer: number } | null>(null);
  const closing = useRef<number | null>(null);

  const cancelOpening = () => {
    if (opening.current === null) return;
    window.clearTimeout(opening.current.timer);
    opening.current = null;
  };
  const cancelClosing = () => {
    if (closing.current === null) return;
    window.clearTimeout(closing.current);
    closing.current = null;
  };
  const close = () => {
    cancelOpening();
    cancelClosing();
    setShown(null);
  };
  const closeSoon = () => {
    cancelClosing();
    closing.current = window.setTimeout(() => {
      closing.current = null;
      setShown(null);
    }, CROSSING);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  const closeSoonRef = useRef(closeSoon);
  closeSoonRef.current = closeSoon;

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const onOver = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.buttons !== 0) return;
      const span = referenceSpan(event.target);
      if (!span) return;
      if (shownRef.current?.span === span) {
        cancelClosing();
        return;
      }
      if (opening.current?.span === span) return;
      cancelOpening();
      const timer = window.setTimeout(() => {
        opening.current = null;
        if (editor.isDestroyed || !span.isConnected || span.hasAttribute("data-missing")) return;
        const aim = aimOf(span);
        const preview = aim === null ? null : (previewOfRef.current?.(aim) ?? null);
        cancelClosing();
        setShown(preview === null ? null : { span, preview });
      }, PREVIEW_DELAY);
      opening.current = { span, timer };
    };
    const onOut = (event: PointerEvent) => {
      const span = referenceSpan(event.target);
      if (!span) return;
      const next = event.relatedTarget;
      if (next instanceof Node && span.contains(next)) return;
      if (opening.current?.span === span) cancelOpening();
      const panel = panelRef.current;
      if (shownRef.current?.span === span && !(next instanceof Node && panel?.contains(next))) closeSoonRef.current();
    };
    dom.addEventListener("pointerover", onOver);
    dom.addEventListener("pointerout", onOut);
    return () => {
      dom.removeEventListener("pointerover", onOver);
      dom.removeEventListener("pointerout", onOut);
      cancelOpening();
      cancelClosing();
    };
  }, [editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    /** An edit may move or remove the reference, so the preview does not outlive it. */
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) closeRef.current();
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  useEffect(() => {
    if (!shown) return;
    const inPanel = (target: EventTarget | null) => target instanceof Node && panelRef.current?.contains(target) === true;
    const onPointerDown = (event: PointerEvent) => {
      if (!inPanel(event.target)) closeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      closeRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [shown]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!shown || !panel) return;
    /** A scroll moves the preview with its reference. The pointer then leaves the reference, and that closes it. */
    const place = () => {
      if (!shown.span.isConnected) {
        closeRef.current();
        return;
      }
      const rect = shown.span.getBoundingClientRect();
      const gap = gapOf(panel);
      const body = Number.parseFloat(getComputedStyle(panel).getPropertyValue("--scale-body")) || 17;
      const width = Math.min(panelWidth(editor, panel, body), window.innerWidth - 2 * gap);
      const belowRoom = window.innerHeight - rect.bottom - 2 * gap;
      const aboveRoom = rect.top - 2 * gap;
      const below = belowRoom >= aboveRoom;
      panel.style.width = `${width}px`;
      panel.style.maxHeight = `${Math.min(24 * body, Math.max(below ? belowRoom : aboveRoom, 4 * body))}px`;
      panel.style.left = `${Math.min(Math.max(rect.left, gap), Math.max(gap, window.innerWidth - width - gap))}px`;
      const height = panel.offsetHeight;
      panel.style.top = `${below ? rect.bottom + gap : Math.max(gap, rect.top - gap - height)}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && panel.contains(event.target)) return;
      place();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [shown]);

  if (!editor || !shown) return null;
  return (
    <div
      ref={panelRef}
      className={styles.panel}
      data-testid="reference-preview"
      onPointerEnter={cancelClosing}
      onPointerLeave={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && shown.span.contains(next)) return;
        closeSoon();
      }}
      onClick={(event) => {
        if (referenceSpan(event.target)) close();
      }}
    >
      <PreviewReading host={editor} preview={shown.preview} />
    </div>
  );
}

/* The preview beside the reference menu. */

/** How long the keys or the pointer rest on a row before its preview is drawn, so a run of arrows draws only the last row. */
const MENU_SETTLE = 120;

/**
 * The row the keys or the pointer are on, drawn beside the menu panel: to its
 * right, or to its left when the right is too narrow for it and the left is
 * wider. It takes no
 * pointer, so a press on it does not close the menu.
 */
export function MenuPreview({
  host,
  aim,
  previewOf,
  menu,
}: {
  host: Editor | null;
  aim: ReferenceAim | null;
  previewOf?: PreviewOf;
  menu: () => HTMLElement | null;
}) {
  const [settled, setSettled] = useState<ReferenceAim | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const aimRef = useRef(aim);
  aimRef.current = aim;
  const aimKey = aim === null ? "" : `${aim.kind}:${aim.id}`;

  useEffect(() => {
    if (aimKey === "") {
      setSettled(null);
      return;
    }
    const timer = window.setTimeout(() => setSettled(aimRef.current), MENU_SETTLE);
    return () => window.clearTimeout(timer);
  }, [aimKey]);

  const preview = settled === null || !previewOf ? null : previewOf(settled);
  const settledKey = settled === null ? "" : `${settled.kind}:${settled.id}`;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || settledKey === "") return;
    const place = () => {
      const box = menu();
      if (!box || !box.isConnected) {
        panel.classList.add(styles.away);
        return;
      }
      const rect = box.getBoundingClientRect();
      const gap = gapOf(panel);
      const body = Number.parseFloat(getComputedStyle(panel).getPropertyValue("--scale-body")) || 17;
      const want = panelWidth(host, panel, body);
      const rightRoom = window.innerWidth - rect.right - 3 * gap;
      const leftRoom = rect.left - 3 * gap;
      const right = rightRoom >= want || rightRoom >= leftRoom;
      const width = Math.min(want, right ? rightRoom : leftRoom);
      panel.classList.toggle(styles.away, width < 12 * body);
      panel.style.width = `${width}px`;
      panel.style.left = `${right ? rect.right + gap : rect.left - gap - width}px`;
      const top = Math.max(gap, Math.min(rect.top, window.innerHeight - gap - 4 * body));
      panel.style.top = `${top}px`;
      panel.style.maxHeight = `${Math.min(24 * body, window.innerHeight - top - gap)}px`;
    };
    place();
    const box = menu();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    if (box) observer.observe(box);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [settledKey, menu, host]);

  if (!host || preview === null) return null;
  return (
    <div ref={panelRef} className={`${styles.panel} ${styles.beside}`} data-testid="reference-menu-preview">
      <PreviewReading key={settledKey} host={host} preview={preview} />
    </div>
  );
}

/* The reading inside the preview. */

/**
 * A second editor that cannot be edited. It takes the indexes and the ink of
 * the editor it stands in, so a reference inside the preview reads as it does
 * on the page. Figures are not read for it, so a figure is not drawn.
 */
function PreviewReading({ host, preview }: { host: Editor; preview: ReferencePreview }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: tiptapExtensions({ nodeViews: true, caret: false }),
    content: preview.doc as JSONContent,
    onCreate: ({ editor: created }) => {
      publishStatementNumbers(created, preview.statementNumbers);
      publishStatementTargets(created, readStatementTargets(host.state));
      publishPageTargets(created, readPageTargets(host.state));
      const ink = host.view.dom.dataset.referenceInk;
      if (ink) created.view.dom.dataset.referenceInk = ink;
    },
  });
  return <EditorContent editor={editor} />;
}
