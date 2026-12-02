/**
 * The current page. The opening is a sheet, and the title is a field in that
 * opening. The editor mounts for the active tab once its document is in
 * memory, and that mount keeps the document it opened with.
 * A later body revision, deck revision, or figure stamp replaces what the
 * mount shows when the file changes on disk.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { DeckValue, DocNode } from "../contract.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { Masthead, MastheadDate, Sheet } from "../../src/combinations/sheet";
import { checkDoc } from "../../src/document/check.ts";
import {
  DeckEditor,
  TiptapEditor,
  deckHasText,
  upgradeFigures,
  upgradeStatements,
  type FigureSources,
  type PreviewOf,
} from "../../src/engines/tiptap/index.ts";
import sheet from "../../src/style/index.scss?inline";
import type { PageTarget, PageTargets, StatementTargets } from "./targets.ts";
import styles from "./page.module.scss";

function composing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/** The level and the number of a numbered page. A page with no number has none. */
function numberedHead(target: PageTarget | undefined): string | undefined {
  if (target === undefined || target.numeral === "") return undefined;
  if (target.word === "") return target.numeral;
  return `${target.word} ${target.numeral}`;
}

function figureNames(doc: DocNode | null, form: "image" | "program"): string[] {
  if (doc === null) return [];
  const found: string[] = [];
  const walk = (node: DocNode) => {
    const src = node.attrs?.src;
    if (node.type === "figure" && node.attrs?.form === form && typeof src === "string" && src !== "") {
      found.push(src);
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return found;
}

function readUpdated(updated: string): Date | null {
  if (updated.trim() === "") return null;
  const date = new Date(updated);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function Page({
  activeId,
  doc,
  title,
  statementNumbers,
  statementTargets,
  pageTargets,
  notation,
  notebookId,
  pageId,
  onOpenStatement,
  onOpenPage,
  previewOf,
  reveal,
  onRevealed,
  deck,
  updated,
  bodyRevision,
  deckRevision,
  figureStamp,
  onDoc,
  onTitle,
  onDeck,
}: {
  activeId: string | null;
  doc: DocNode | undefined;
  title: string;
  statementNumbers: ReadonlyMap<string, string>;
  statementTargets: StatementTargets;
  pageTargets: PageTargets;
  notation: NotebookNotation;
  notebookId: string;
  pageId: string;
  onOpenStatement: (id: string, where: "current" | "new-tab") => void;
  onOpenPage: (id: string, where: "current" | "new-tab") => void;
  previewOf: PreviewOf;
  reveal: string | null;
  onRevealed: () => void;
  deck: DeckValue;
  updated: string;
  /** Replaces the reading when the document file changes on disk. */
  bodyRevision: number;
  /** Replaces the deck when its file changes on disk. */
  deckRevision: number;
  /** Reads figure files again when one of them changes on disk. */
  figureStamp: number;
  onDoc: (id: string, doc: DocNode) => void;
  onTitle: (id: string, title: string) => void;
  onDeck: (id: string, deck: DeckValue) => void;
}) {
  const [snapshot, setSnapshot] = useState<{ id: string; doc: DocNode; revision: number } | null>(null);
  const [titleFocused, setTitleFocused] = useState(false);
  const [deckHold, setDeckHold] = useState<string | null>(null);
  const deckHoldRef = useRef<string | null>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const imageKey = figureNames(doc ?? null, "image").join("\n");
  const programKey = figureNames(doc ?? null, "program").join("\n");
  const figureKey = `${notebookId}\n${pageId}\n${imageKey}\n${programKey}\n${figureStamp}`;
  const pending = imageKey !== "" || programKey !== "";
  const [figureSession, setFigureSession] = useState<{ key: string; sources: FigureSources }>({
    key: figureKey,
    sources: { settled: !pending, urls: new Map(), programs: new Map(), sheet },
  });
  let figureSources = figureSession.sources;
  if (figureSession.key !== figureKey) {
    figureSources = { settled: !pending, urls: new Map(), programs: new Map(), sheet };
    setFigureSession({ key: figureKey, sources: figureSources });
  }

  let shown = snapshot;
  if (activeId === null || doc === undefined) {
    if (shown !== null && shown.id !== activeId) shown = null;
  } else if (shown === null || shown.id !== activeId || shown.revision !== bodyRevision) {
    shown = { id: activeId, doc, revision: bodyRevision };
  }
  if (shown !== snapshot) setSnapshot(shown);

  if (deckHoldRef.current !== null && deckHoldRef.current !== activeId) deckHoldRef.current = null;
  if (deckHold !== null && deckHold !== activeId) setDeckHold(null);

  function focusReading() {
    const root = readingRef.current?.querySelector(".ProseMirror");
    if (root instanceof HTMLElement) root.focus();
  }

  useEffect(() => {
    const images = imageKey === "" ? [] : imageKey.split("\n");
    const programs = programKey === "" ? [] : programKey.split("\n");
    const api = window.workspace;
    if ((images.length === 0 && programs.length === 0) || !api || notebookId === "" || pageId === "") return;
    let cancelled = false;
    void Promise.all([
      Promise.all(
        images.map(async (src) => {
          try {
            return [src, await api.readFigure(notebookId, pageId, src)] as const;
          } catch {
            return null;
          }
        }),
      ),
      Promise.all(
        programs.map(async (src) => {
          try {
            return [src, await api.readFigureProgram(notebookId, pageId, src)] as const;
          } catch {
            return null;
          }
        }),
      ),
    ]).then(([imageRows, programRows]) => {
      if (cancelled) return;
      const urls = new Map<string, string>();
      for (const row of imageRows) {
        if (row) urls.set(row[0], row[1]);
      }
      const compiled = new Map<string, { script: string; css: string }>();
      for (const row of programRows) {
        if (row) compiled.set(row[0], row[1]);
      }
      setFigureSession({ key: figureKey, sources: { settled: true, urls, programs: compiled, sheet } });
    });
    return () => {
      cancelled = true;
    };
  }, [notebookId, pageId, imageKey, programKey, figureKey]);

  const open = activeId !== null && shown !== null && shown.id === activeId ? shown : null;
  const openedDoc = open === null ? null : upgradeFigures(upgradeStatements(open.doc));
  const problem = openedDoc === null ? null : checkDoc(openedDoc);
  const updatedAt = readUpdated(updated);

  const name = open === null || activeId === null ? undefined : numberedHead(pageTargets.get(pageId));

  const holding = activeId !== null && (deckHold === activeId || deckHoldRef.current === activeId);
  const showDeck = open !== null && activeId !== null && (deckHasText(deck) || titleFocused || holding);
  const deckNode: ReactNode | undefined =
    showDeck && activeId !== null ? (
      <span className={styles.deck}>
      <DeckEditor
        key={`${activeId}:${deckRevision}`}
        value={deck}
        onChange={(next) => onDeck(activeId, next)}
        onLeave={focusReading}
        onFocus={() => {
          deckHoldRef.current = activeId;
          setDeckHold(activeId);
        }}
        onBlur={() => {
          if (deckHoldRef.current === activeId) deckHoldRef.current = null;
          setDeckHold((current) => (current === activeId ? null : current));
        }}
        statementTargets={statementTargets}
        pageTargets={pageTargets}
        pageId={pageId}
        notation={notation}
      />
      </span>
    ) : undefined;

  const titleInput =
    open === null || activeId === null ? null : (
      <textarea
        className={styles.title}
        aria-label="Title"
        placeholder="Untitled"
        rows={1}
        value={title}
        onChange={(event) => onTitle(activeId, event.target.value.replaceAll("\n", ""))}
        onFocus={() => setTitleFocused(true)}
        onBlur={() => setTitleFocused(false)}
        onKeyDown={(event) => {
          if (composing(event) || event.key !== "Enter") return;
          event.preventDefault();
          focusReading();
        }}
      />
    );
  return (
    <div className={styles.folio}>
      {/* Each page takes a scroller of its own. A kept scroller keeps its place, and Chromium has been seen
          to keep tiles of the earlier page in its layer, drawn where no element stands. */}
      <div key={activeId ?? ""} className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          {titleInput === null ? null : (
            <Masthead
              name={name}
              title={titleInput}
              deck={deckNode}
              record={updatedAt === null ? undefined : [<MastheadDate key="date" date={updatedAt} />]}
            />
          )}
          <div ref={readingRef} data-live-reading="">
            {openedDoc === null || activeId === null ? null : problem === null ? (
              <TiptapEditor
                key={`${activeId}:${bodyRevision}`}
                doc={openedDoc}
                onDoc={(next) => onDoc(activeId, next)}
                statementNumbers={statementNumbers}
                statementTargets={statementTargets}
                pageTargets={pageTargets}
                notation={notation}
                figureSources={figureSources}
                pageId={pageId}
                onOpenStatement={onOpenStatement}
                onOpenPage={onOpenPage}
                previewOf={previewOf}
                onOpenLink={(url) => {
                  void window.workspace.openExternal(url);
                }}
                reveal={reveal}
                onRevealed={onRevealed}
              />
            ) : (
              <p>This page cannot be opened.</p>
            )}
          </div>
        </Sheet>
      </div>
    </div>
  );
}
