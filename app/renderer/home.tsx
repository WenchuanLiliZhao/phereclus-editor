/**
 * The notebooks of the open folder.
 * A cover opens a notebook.
 */

import type { JSX } from "react";
import { Masthead, MastheadDate, Sheet } from "phereclus";
import { UNTITLED_TITLE, type NotebookSummary } from "../contract.ts";
import { Shelf } from "../../src/components/shelf/index.tsx";
import { openWhere, type OpenWhere } from "./session.ts";
import styles from "./home.module.scss";

function shownTitle(title: string): string {
  return title.length === 0 ? UNTITLED_TITLE : title;
}

function readUpdated(updated: string): Date | null {
  if (updated.trim() === "") return null;
  const date = new Date(updated);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function HomeView(props: {
  notebooks: readonly NotebookSummary[];
  onOpen: (id: string, where: OpenWhere) => void;
  onCreate: () => void;
}): JSX.Element {
  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title="Notebooks" />
          <Shelf
            label="Notebooks"
            actionsLabel="Notebook actions"
            items={props.notebooks.map((notebook) => {
              const updated = readUpdated(notebook.updated);
              return {
                id: notebook.id,
                title: shownTitle(notebook.title),
                detail: updated === null ? undefined : <MastheadDate date={updated} />,
              };
            })}
            onOpen={(id: string, event: { metaKey: boolean }) => props.onOpen(id, openWhere(event))}
            newLabel="New notebook"
            onNew={props.onCreate}
          />
        </Sheet>
      </div>
    </div>
  );
}
