/**
 * The notebook the window is showing.
 * The opening is a sheet, and the title is a field in that opening.
 * The introduction is edited in that sheet, and the notebook's settings open from it.
 * A new page at the root of the notebook is made from the sidebar.
 */

import { useRef, type JSX, type KeyboardEvent } from "react";
import { Button } from "../../src/components/button";
import { Masthead, MastheadDate, Sheet } from "../../src/combinations/sheet";
import { UNTITLED_TITLE, type DocNode } from "../contract.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { TiptapEditor, upgradeStatements, type PreviewOf } from "../../src/engines/tiptap/index.ts";
import type { PageTargets, StatementTargets } from "./targets.ts";
import styles from "./notebook.module.scss";

function composing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

function readUpdated(updated: string): Date | null {
  if (updated.trim() === "") return null;
  const date = new Date(updated);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function NotebookView({
  notebookId,
  title,
  updated,
  intro,
  statementNumbers,
  statementTargets,
  pageTargets,
  notation,
  pageId,
  onOpenStatement,
  onOpenPage,
  previewOf,
  reveal,
  onRevealed,
  introRevision,
  onTitle,
  onIntro,
  onOpenSettings,
}: {
  notebookId: string;
  title: string;
  updated: string;
  intro: DocNode | null;
  statementNumbers: ReadonlyMap<string, string>;
  statementTargets: StatementTargets;
  pageTargets: PageTargets;
  notation: NotebookNotation;
  pageId: string;
  onOpenStatement: (id: string, where: "current" | "new-tab") => void;
  onOpenPage: (id: string, where: "current" | "new-tab") => void;
  previewOf: PreviewOf;
  reveal: string | null;
  onRevealed: () => void;
  /** Replaces the introduction when its file changes on disk. */
  introRevision: number;
  onTitle: (notebookId: string, title: string) => void;
  onIntro: (notebookId: string, doc: DocNode) => void;
  onOpenSettings: (notebookId: string) => void;
}): JSX.Element {
  const updatedAt = readUpdated(updated);
  const readingRef = useRef<HTMLDivElement>(null);

  function focusReading() {
    const root = readingRef.current?.querySelector(".ProseMirror");
    if (root instanceof HTMLElement) root.focus();
  }

  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead
            title={
              <textarea
                key={notebookId}
                className={styles.title}
                aria-label="Notebook title"
                placeholder={UNTITLED_TITLE}
                rows={1}
                value={title}
                onChange={(event) => onTitle(notebookId, event.target.value.replaceAll("\n", ""))}
                onKeyDown={(event) => {
                  if (composing(event) || event.key !== "Enter") return;
                  event.preventDefault();
                  focusReading();
                }}
              />
            }
            record={updatedAt === null ? undefined : [<MastheadDate key="date" date={updatedAt} />]}
          />
          <div className={styles.command}>
            <Button type="button" variant="ghost" size="medium" onClick={() => onOpenSettings(notebookId)}>
              Notebook settings
            </Button>
          </div>
          {intro === null ? null : (
            <div ref={readingRef} data-live-reading="">
              <TiptapEditor
                key={`${notebookId}:${introRevision}`}
                doc={upgradeStatements(intro)}
                statementNumbers={statementNumbers}
                statementTargets={statementTargets}
                pageTargets={pageTargets}
                notation={notation}
                pageId={pageId}
                onOpenStatement={onOpenStatement}
                onOpenPage={onOpenPage}
                previewOf={previewOf}
                onOpenLink={(url) => {
                  void window.workspace.openExternal(url);
                }}
                reveal={reveal}
                onRevealed={onRevealed}
                onDoc={(doc) => onIntro(notebookId, doc)}
              />
            </div>
          )}
        </Sheet>
      </div>
    </div>
  );
}
