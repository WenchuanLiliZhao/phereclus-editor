/**
 * The notebook the window is showing.
 * The opening is a sheet, and the title is a field in that opening.
 * A new page of the notebook is made from here.
 */

import type { JSX, KeyboardEvent } from "react";
import { FilePlus } from "lucide-react";
import { Button, Masthead, MastheadDate, Sheet } from "phereclus";
import { UNTITLED_TITLE } from "../contract.ts";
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
  onTitle,
  onCreatePage,
}: {
  notebookId: string;
  title: string;
  updated: string;
  onTitle: (notebookId: string, title: string) => void;
  onCreatePage: (notebookId: string) => void;
}): JSX.Element {
  const updatedAt = readUpdated(updated);

  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead
            title={
              <input
                key={notebookId}
                className={styles.title}
                aria-label="Notebook title"
                placeholder={UNTITLED_TITLE}
                value={title}
                onChange={(event) => onTitle(notebookId, event.target.value)}
                onKeyDown={(event) => {
                  if (composing(event) || event.key !== "Enter") return;
                  event.preventDefault();
                }}
              />
            }
            record={updatedAt === null ? undefined : [<MastheadDate key="date" date={updatedAt} />]}
          />
          <Button
            type="button"
            variant="outlined"
            size="medium"
            startIcon={FilePlus}
            onClick={() => onCreatePage(notebookId)}
          >
            New page
          </Button>
        </Sheet>
      </div>
    </div>
  );
}
