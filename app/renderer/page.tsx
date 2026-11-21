/**
 * The current page. The opening is a sheet, and the title is a field in that
 * opening. The editor mounts for the active tab once its document is in
 * memory, and that mount keeps the document it opened with.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { DocNode } from "../contract.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { Masthead, MastheadDate, Sheet } from "phereclus";
import { checkDoc } from "../../src/document/check.ts";
import { TiptapEditor } from "../../src/engines/tiptap/editor.tsx";
import sheet from "phereclus/style.css?raw";
import type { FigureSources } from "../../src/engines/tiptap/figure.ts";
import { upgradeStatements } from "../../src/engines/tiptap/statements.ts";
import type { StatementTargets } from "./targets.ts";
import styles from "./page.module.scss";

type Draft = { id: string; value: string };

function composing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

function hasText(value: string): boolean {
  return value.trim() !== "";
}

function ancestorTitle(title: string): string {
  return title === "" ? "Untitled" : title;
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
  number,
  statementNumbers,
  statementTargets,
  notation,
  notebookId,
  pageId,
  onOpenStatement,
  reveal,
  onRevealed,
  deck,
  updated,
  notebookTitle,
  parents,
  onDoc,
  onTitle,
  onDeck,
}: {
  activeId: string | null;
  doc: DocNode | undefined;
  title: string;
  number: string;
  statementNumbers: ReadonlyMap<string, string>;
  statementTargets: StatementTargets;
  notation: NotebookNotation;
  notebookId: string;
  pageId: string;
  onOpenStatement: (id: string, where: "current" | "new-tab") => void;
  reveal: string | null;
  onRevealed: () => void;
  deck: string;
  updated: string;
  notebookTitle: string;
  parents: readonly string[];
  onDoc: (id: string, doc: DocNode) => void;
  onTitle: (id: string, title: string) => void;
  onDeck: (id: string, deck: string) => void;
}) {
  const [snapshot, setSnapshot] = useState<{ id: string; doc: DocNode } | null>(null);
  const [titleFocused, setTitleFocused] = useState(false);
  const [deckSession, setDeckSession] = useState<Draft | null>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const imageKey = figureNames(doc ?? null, "image").join("\n");
  const programKey = figureNames(doc ?? null, "program").join("\n");
  const figureKey = `${notebookId}\n${pageId}\n${imageKey}\n${programKey}`;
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
  } else if (shown === null || shown.id !== activeId) {
    shown = { id: activeId, doc };
  }
  if (shown !== snapshot) setSnapshot(shown);

  let deckEdit = deckSession;
  if (deckEdit !== null && deckEdit.id !== activeId) {
    deckEdit = null;
    setDeckSession(null);
  }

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
  const openedDoc = open === null ? null : upgradeStatements(open.doc);
  const problem = openedDoc === null ? null : checkDoc(openedDoc);
  const updatedAt = readUpdated(updated);

  const name =
    open === null || activeId === null
      ? undefined
      : [notebookTitle, ...parents].map(ancestorTitle).join(" \u00b7 ");

  let deckNode: ReactNode | undefined;
  if (open !== null && activeId !== null && deckEdit !== null) {
    const editing = deckEdit;
    deckNode = (
      <textarea
        className={`${styles.deck} ${styles.deckField}`}
        aria-label="Deck"
        autoFocus
        rows={1}
        value={editing.value}
        onChange={(event) => setDeckSession({ id: editing.id, value: event.target.value })}
        onBlur={(event) => {
          onDeck(editing.id, event.currentTarget.value.trim());
          setDeckSession(null);
        }}
        onKeyDown={(event) => {
          if (composing(event) || event.key !== "Enter") return;
          event.preventDefault();
          focusReading();
        }}
      />
    );
  } else if (open !== null && hasText(deck)) {
    deckNode = deck;
  } else if (open !== null && activeId !== null && titleFocused) {
    deckNode = (
      <button
        type="button"
        className={styles.deck}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setDeckSession({ id: activeId, value: deck })}
      >
        Deck
      </button>
    );
  }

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
  const titleField =
    titleInput === null ? null : number === "" ? (
      titleInput
    ) : (
      <span className={styles.titleLine}>
        <span className={styles.number}>{number}</span>
        <span className={styles.indexGap}>{"  "}</span>
        {titleInput}
      </span>
    );

  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          {titleField === null ? null : (
            <Masthead
              name={name}
              title={titleField}
              deck={deckNode}
              record={updatedAt === null ? undefined : [<MastheadDate key="date" date={updatedAt} />]}
            />
          )}
          <div ref={readingRef} data-live-reading="">
            {openedDoc === null || activeId === null ? null : problem === null ? (
              <TiptapEditor
                key={activeId}
                doc={openedDoc}
                onDoc={(next) => onDoc(activeId, next)}
                statementNumbers={statementNumbers}
                statementTargets={statementTargets}
                notation={notation}
                figureSources={figureSources}
                pageId={pageId}
                onOpenStatement={onOpenStatement}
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
