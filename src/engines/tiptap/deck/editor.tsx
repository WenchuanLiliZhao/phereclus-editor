/**
 * The deck, edited as one paragraph.
 * The line is the editor, so a click on the placeholder focuses it.
 * Enter leaves it for the reading. A block cannot be inserted here.
 */

import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { publishPageTargets, type PageTargets } from "../../../blocks/page-ref/targets.ts";
import { publishStatementTargets } from "../../../blocks/statement/targets.ts";
import type { DocNode } from "../../../document/node.ts";
import type { NotebookNotation } from "../../../notation/notation.ts";
import { deckExtensions, deckJson, storedDeck } from "./index.ts";
import { deckField } from "../inline/index.ts";
import { useInlineInsert } from "../insert/index.tsx";
import { typedChange } from "../insert/triggers.ts";
import { isImeKey } from "../shared/dom.ts";
import { storedJSON } from "../schema/stored.ts";
import type { StatementTargets } from "../statement/index.ts";
import "./editor.scss";
import "../schema/focus.scss";
import "../math/index.scss";

const emptyPageTargets: PageTargets = new Map();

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
  pageTargets = emptyPageTargets,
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
  pageTargets?: PageTargets;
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
  const pagesRef = useRef(pageTargets);
  pagesRef.current = pageTargets;
  const editorRef = useRef<Editor | null>(null);
  const syncRef = useRef<(editor: Editor, typed: boolean) => void>(() => undefined);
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
      publishPageTargets(created, pagesRef.current);
      syncRef.current(created, false);
    },
    onUpdate: ({ editor: updated, transaction }) => {
      const next = storedDeck(storedJSON(updated) as DocNode);
      if (!sameDeck(next, echoed.current)) {
        echoed.current = next;
        onChangeRef.current(next);
      }
      syncRef.current(updated, typedChange(transaction));
    },
    onSelectionUpdate: ({ editor: updated }) => {
      syncRef.current(updated, false);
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
    pageTargets,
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

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    publishPageTargets(editor, pageTargets);
  }, [editor, pageTargets]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dom.dataset.referenceInk = notation.reference;
  }, [editor, notation.reference]);

  return (
    <div className="deck-editor" onMouseDown={() => onFocusRef.current()}>
      <EditorContent editor={editor} />
      {insert.overlays}
    </div>
  );
}
