/**
 * The notebook the window is showing.
 * The opening is a sheet, and the title is a field in that opening.
 * The introduction is edited in that sheet, and the notebook's settings open from it.
 * A new page of the notebook is made from here.
 */

import { useRef, type JSX, type KeyboardEvent } from "react";
import { FilePlus } from "lucide-react";
import { Button, Masthead, MastheadDate, Sheet } from "phereclus";
import { UNTITLED_TITLE, type DocNode } from "../contract.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { TiptapEditor } from "../../src/engines/tiptap/editor.tsx";
import { upgradeStatements } from "../../src/engines/tiptap/statements.ts";
import type { StatementTargets } from "./targets.ts";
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
  notation,
  pageId,
  onOpenStatement,
  reveal,
  onRevealed,
  onTitle,
  onIntro,
  onOpenSettings,
  onCreatePage,
}: {
  notebookId: string;
  title: string;
  updated: string;
  intro: DocNode | null;
  statementNumbers: ReadonlyMap<string, string>;
  statementTargets: StatementTargets;
  notation: NotebookNotation;
  pageId: string;
  onOpenStatement: (id: string, where: "current" | "new-tab") => void;
  reveal: string | null;
  onRevealed: () => void;
  onTitle: (notebookId: string, title: string) => void;
  onIntro: (notebookId: string, doc: DocNode) => void;
  onOpenSettings: (notebookId: string) => void;
  onCreatePage: (notebookId: string) => void;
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
                key={notebookId}
                doc={upgradeStatements(intro)}
                statementNumbers={statementNumbers}
                statementTargets={statementTargets}
                notation={notation}
                pageId={pageId}
                onOpenStatement={onOpenStatement}
                onOpenLink={(url) => {
                  void window.workspace.openExternal(url);
                }}
                reveal={reveal}
                onRevealed={onRevealed}
                onDoc={(doc) => onIntro(notebookId, doc)}
              />
            </div>
          )}
          <div className={styles.command}>
            <Button
              type="button"
              variant="outlined"
              size="medium"
              startIcon={FilePlus}
              onClick={() => onCreatePage(notebookId)}
            >
              New page
            </Button>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
