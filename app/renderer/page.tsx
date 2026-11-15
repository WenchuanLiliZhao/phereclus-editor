/**
 * The current page. The title is its own field. The editor mounts for the
 * active tab once its document is in memory, and that mount keeps the
 * document it opened with.
 */

import { useState } from "react";
import type { DocNode } from "../contract.ts";
import { Button } from "phereclus";
import { Callout } from "../../src/components/callout/index.tsx";
import { checkDoc } from "../../src/document/check.ts";
import { TiptapEditor } from "../../src/engines/tiptap/editor.tsx";
import styles from "./page.module.scss";

export function Page({
  activeId,
  doc,
  title,
  trashed,
  onDoc,
  onTitle,
  onPutBack,
}: {
  activeId: string | null;
  doc: DocNode | undefined;
  title: string;
  trashed: boolean;
  onDoc: (id: string, doc: DocNode) => void;
  onTitle: (id: string, title: string) => void;
  onPutBack: (id: string) => void | Promise<void>;
}) {
  const [snapshot, setSnapshot] = useState<{ id: string; doc: DocNode } | null>(null);

  let shown = snapshot;
  if (activeId === null || doc === undefined) {
    if (shown !== null && shown.id !== activeId) shown = null;
  } else if (shown === null || shown.id !== activeId) {
    shown = { id: activeId, doc };
  }
  if (shown !== snapshot) setSnapshot(shown);

  const warning =
    trashed && activeId !== null ? (
      <Callout kind="warning">
        <p>This page is in the trash.</p>
        <Button type="button" variant="ghost" size="medium" onClick={() => void onPutBack(activeId)}>
          Put back
        </Button>
      </Callout>
    ) : null;

  if (activeId === null || shown === null || shown.id !== activeId) {
    return (
      <div className={styles.folio}>
        {warning}
        <div className={styles.page} />
      </div>
    );
  }
  const problem = checkDoc(shown.doc);

  return (
    <div className={styles.folio}>
      {warning}
      <div className={styles.page}>
        <input
          className={styles.title}
          aria-label="Title"
          placeholder="Untitled"
          value={title}
          onChange={(event) => onTitle(activeId, event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            const native = event.nativeEvent;
            if (native.isComposing || native.keyCode === 229) return;
            event.preventDefault();
            const root = event.currentTarget.parentElement?.querySelector(".ProseMirror");
            if (root instanceof HTMLElement) root.focus();
          }}
        />
        {problem === null ? (
          <TiptapEditor key={activeId} doc={shown.doc} onDoc={(next) => onDoc(activeId, next)} />
        ) : (
          <p>This page cannot be opened.</p>
        )}
      </div>
    </div>
  );
}
