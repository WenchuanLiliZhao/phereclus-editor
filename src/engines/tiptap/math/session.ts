/**
 * The formula that is open, and the source being written into it.
 * Closing writes the source. Abandoning drops the preview and leaves the stored formula.
 */

import { useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import type { InlineField } from "../inline/index.ts";
import type { MathSession } from "./field.tsx";
import { commitMath, insertMath, type MathKind, type MathLeave } from "./insert.ts";
import { isMathName, latexRenders } from "./index.ts";
import { clearPreview, showPreview } from "./preview.ts";

export function useMathSession(
  editorRef: { current: Editor | null },
  fieldAtRef: { current: (state: EditorState) => InlineField | null },
  closeMenus: { current: () => void },
) {
  const [session, setSession] = useState<MathSession | null>(null);
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  const sessionRef = useRef<MathSession | null>(null);
  sessionRef.current = session;
  const sourceRef = useRef("");
  const lastGood = useRef("");
  const leaving = useRef(false);
  const frame = useRef(0);

  function openAt(pos: number) {
    const current = editorRef.current;
    if (!current) return;
    const node = current.state.doc.nodeAt(pos);
    if (!node || !isMathName(node.type.name)) return;
    const stored = typeof node.attrs.latex === "string" ? node.attrs.latex : "";
    const display = node.type.name === "blockMath";
    const readable = latexRenders(stored, display);
    leaving.current = false;
    lastGood.current = readable ? stored : "";
    sourceRef.current = stored;
    setSource(stored);
    setError(stored.trim() !== "" && !readable);
    setSession({ pos, kind: node.type.name });
    closeMenus.current();
    showPreview(current.view, pos, readable ? stored : "");
  }

  function onSource(value: string) {
    const current = editorRef.current;
    const open = sessionRef.current;
    if (!current || !open) return;
    sourceRef.current = value;
    setSource(value);
    const display = open.kind === "blockMath";
    const readable = latexRenders(value, display);
    setError(value.trim() !== "" && !readable);
    if (value.trim() === "" || readable) lastGood.current = value;
    const drawn = value.trim() === "" || readable ? value : lastGood.current;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const live = editorRef.current;
      const still = sessionRef.current;
      if (!live || live.isDestroyed || !still) return;
      showPreview(live.view, still.pos, drawn);
    });
  }

  function closeField(place: MathLeave) {
    const current = editorRef.current;
    if (!current || leaving.current || !sessionRef.current) return;
    leaving.current = true;
    cancelAnimationFrame(frame.current);
    commitMath(current, sourceRef.current, place);
    sessionRef.current = null;
    setSession(null);
    setError(false);
  }

  function abandonField() {
    const current = editorRef.current;
    leaving.current = true;
    cancelAnimationFrame(frame.current);
    if (current && !current.isDestroyed) clearPreview(current.view);
    sessionRef.current = null;
    setSession(null);
    setError(false);
  }

  function begin(kind: MathKind) {
    const current = editorRef.current;
    if (!current) return;
    if (kind === "blockMath" && fieldAtRef.current(current.state) !== null) return;
    const pos = insertMath(current, kind);
    if (pos == null) return;
    openAt(pos);
  }

  return { session, source, error, sessionRef, frame, openAt, onSource, closeField, abandonField, begin };
}
