/**
 * The deck, edited as one paragraph.
 * The line is the editor, so a click on the placeholder focuses it.
 * Enter leaves it for the reading. A block cannot be inserted here.
 */

import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { publishStatementTargets } from "../../../blocks/statement/targets.ts";
import type { DocNode } from "../../../document/node.ts";
import type { NotebookNotation } from "../../../notation/notation.ts";
import { deckExtensions, deckJson, storedDeck } from "./index.ts";
import { deckField } from "../inline/index.ts";
import { useInlineInsert } from "../insert/index.tsx";
import { isImeKey } from "../shared/dom.ts";
import { storedJSON } from "../schema/stored.ts";
import type { StatementTargets } from "../statement/index.ts";
import "./editor.scss";
import "../schema/focus.scss";
import "../math/index.scss";

function sameDeck(left: string | DocNode, right: string | DocNode): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function DeckEditor({
  value,
  onChange,
  onLeave,
  onFocus,
  onBlur,
  statementTargets,
  pageId,
  notation,
  mentions = [],
}: {
  value: string | DocNode;
  onChange: (value: string | DocNode) => void;
  onLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
  statementTargets: StatementTargets;
  pageId: string;
  notation: NotebookNotation;
  mentions?: readonly { id: string }[];
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  const echoed = useRef(value);
  const targetsRef = useRef(statementTargets);
  targetsRef.current = statementTargets;
  const editorRef = useRef<Editor | null>(null);
  const syncRef = useRef<(editor: Editor) => void>(() => undefined);
  const mathKeyRef = useRef<(event: KeyboardEvent) => boolean>(() => false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: deckExtensions(),
    content: deckJson(value),
    editorProps: {
      attributes: {
        "aria-label": "Deck",
        role: "textbox",
        "aria-multiline": "true",
      },
      handleKeyDown(_view, event) {
        if (isImeKey(event)) return false;
        if (event.key === "Enter" && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
          event.preventDefault();
          onLeaveRef.current();
          return true;
        }
        return mathKeyRef.current(event);
      },
    },
    onCreate: ({ editor: created }) => {
      publishStatementTargets(created, targetsRef.current);
      syncRef.current(created);
    },
    onUpdate: ({ editor: updated }) => {
      const next = storedDeck(storedJSON(updated) as DocNode);
      if (!sameDeck(next, echoed.current)) {
        echoed.current = next;
        onChangeRef.current(next);
      }
      syncRef.current(updated);
    },
    onSelectionUpdate: ({ editor: updated }) => {
      syncRef.current(updated);
    },
    onFocus: () => onFocusRef.current(),
    onBlur: () => onBlurRef.current(),
  });
  editorRef.current = editor;

  const insert = useInlineInsert({
    editor,
    editorRef,
    fieldAt: () => deckField,
    statementTargets,
    pageId,
    mentions,
    notation,
  });
  syncRef.current = insert.sync;
  mathKeyRef.current = insert.mathKey;

  useEffect(() => {
    echoed.current = value;
  }, [value]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    publishStatementTargets(editor, statementTargets);
  }, [editor, statementTargets]);

  return (
    <div className="deck-editor" onMouseDown={() => onFocusRef.current()}>
      <EditorContent editor={editor} />
      {insert.overlays}
    </div>
  );
}
