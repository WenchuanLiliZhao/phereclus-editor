/**
 * The frame the reading, the bars, and the comments share.
 * A bar can sit in the margin beside the text, and a note beside the reading.
 */

import { useRef, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";
import { BlockBars } from "../block/bars.tsx";
import { CommentNotes } from "../comment/notes.tsx";
import styles from "./frame.module.scss";

/** The editor and the bars share this frame, so a bar can sit in the margin beside the text. */
export function EditorFrame({
  editor,
  editingPos = null,
  onOpenLink,
  children,
}: {
  editor: Editor | null;
  editingPos?: number | null;
  onOpenLink?: (url: string) => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [commented, setCommented] = useState<number | null>(null);
  return (
    <div className={styles.frame} ref={frame}>
      {editor ? <BlockBars editor={editor} frame={frame} editingPos={editingPos} commentedPos={commented} /> : null}
      {editor ? <CommentNotes editor={editor} frame={frame} onOpenLink={onOpenLink} onChosen={setCommented} /> : null}
      {children}
    </div>
  );
}
