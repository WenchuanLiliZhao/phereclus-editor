/**
 * The current page. The editor mounts for the active tab once its body is in
 * memory, and that mount keeps the body it opened with.
 */

import { useState } from "react";
import { TiptapEditor } from "../../src/engines/tiptap/editor.tsx";
import styles from "./page.module.scss";

export function Page({
  activeId,
  markdown,
  onMarkdown,
}: {
  activeId: string | null;
  markdown: string | undefined;
  onMarkdown: (id: string, markdown: string) => void;
}) {
  const [snapshot, setSnapshot] = useState<{ id: string; markdown: string } | null>(null);

  let shown = snapshot;
  if (activeId === null || markdown === undefined) {
    if (shown !== null && shown.id !== activeId) shown = null;
  } else if (shown === null || shown.id !== activeId) {
    shown = { id: activeId, markdown };
  }
  if (shown !== snapshot) setSnapshot(shown);

  return (
    <div className={styles.page}>
      {activeId !== null && shown !== null && shown.id === activeId ? (
        <TiptapEditor
          key={activeId}
          markdown={shown.markdown}
          onMarkdown={(value) => onMarkdown(activeId, value)}
        />
      ) : null}
    </div>
  );
}
