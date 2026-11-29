/**
 * The TipTap view shared by the lab and the product window.
 * The slash menu, the reference menu, and the formula source are drawn by
 * the inline insert. Blocks, comments, and the bars stay here.
 */

import type { JSONContent } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { publishFigureSources } from "../../../blocks/figure/index.ts";
import { publishPageTargets, type PageTargets } from "../../../blocks/page-ref/targets.ts";
import { publishStatementNumbers } from "../../../blocks/statement/index.ts";
import type { DocNode } from "../../../document/node.ts";
import { defaultNotation, type NotebookNotation } from "../../../notation/notation.ts";
import { abandonCommentSession, commitCommentSession } from "../comment/index.ts";
import type { FigureSources } from "../figure/index.ts";
import { inlineFieldAt } from "../inline/index.ts";
import { useInlineInsert } from "../insert/index.tsx";
import { typedChange } from "../insert/triggers.ts";
import { ListPanelHost } from "../list/panel.tsx";
import { TableMenuHost } from "../table/menu.tsx";
import "../table/table.scss";
import "../math/index.scss";
import { ReferenceHost } from "../reference/host.tsx";
import { ReferencePreviewHost, type PreviewOf } from "../reference/preview.tsx";
import "../block/range.scss";
import { tiptapExtensions } from "../schema/index.ts";
import "../schema/focus.scss";
import { storedJSON } from "../schema/stored.ts";
import { openedSelection, publishStatementTargets, type StatementTargets } from "../statement/index.ts";
import { EnvironmentPanelHost } from "../environment/panel.tsx";
import { StatementPanelHost } from "../statement/panel.tsx";
import { EditorFrame } from "./frame.tsx";
import { usePageKeys } from "./keys.ts";
import { usePageNotation } from "./notation.ts";
import { bindPendingEdit } from "./pending.ts";
import { keepWritingRoom } from "./room.ts";
import "./room.scss";
import "./indent.scss";
import { pageRows } from "./rows.ts";

const emptyStatementNumbers: ReadonlyMap<string, string> = new Map();
const emptyStatementTargets: StatementTargets = new Map();
const emptyPageTargets: PageTargets = new Map();
const emptyNotation: NotebookNotation = defaultNotation();
const readyFigures: FigureSources = { settled: true, urls: new Map(), programs: new Map(), sheet: "" };

export function TiptapEditor({
  doc,
  onDoc,
  mentions = [],
  statementNumbers = emptyStatementNumbers,
  statementTargets = emptyStatementTargets,
  pageTargets = emptyPageTargets,
  notation = emptyNotation,
  figureSources = readyFigures,
  pageId = "",
  onOpenStatement,
  onOpenPage,
  onOpenLink,
  previewOf,
  reveal = null,
  onRevealed,
}: {
  doc: DocNode;
  onDoc: (doc: DocNode) => void;
  mentions?: readonly { id: string }[];
  statementNumbers?: ReadonlyMap<string, string>;
  statementTargets?: StatementTargets;
  pageTargets?: PageTargets;
  notation?: NotebookNotation;
  figureSources?: FigureSources;
  pageId?: string;
  onOpenStatement?: (id: string, where: "current" | "new-tab") => void;
  onOpenPage?: (id: string, where: "current" | "new-tab") => void;
  onOpenLink?: (url: string) => void;
  previewOf?: PreviewOf;
  reveal?: string | null;
  onRevealed?: () => void;
}) {
  const onDocRef = useRef(onDoc);
  onDocRef.current = onDoc;
  const editorRef = useRef<Editor | null>(null);
  const numbersRef = useRef(statementNumbers);
  numbersRef.current = statementNumbers;
  const targetsRef = useRef(statementTargets);
  targetsRef.current = statementTargets;
  const pagesRef = useRef(pageTargets);
  pagesRef.current = pageTargets;
  const notationRef = useRef(notation);
  notationRef.current = notation;
  const syncRef = useRef<(editor: Editor, typed: boolean) => void>(() => undefined);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: tiptapExtensions({ nodeViews: true }),
    content: doc as JSONContent,
    onCreate: ({ editor: created }) => {
      publishStatementNumbers(created, numbersRef.current);
      publishStatementTargets(created, targetsRef.current);
      publishPageTargets(created, pagesRef.current);
      const opened = openedSelection(created.state);
      if (opened) created.view.dispatch(created.state.tr.setSelection(opened));
      const at = created.state.selection.$from;
      // A stored at sign opens the menu only with the caret at its end. A document
      // opened on that sign leaves the caret there.
      const field = inlineFieldAt(at);
      if (
        created.state.selection.empty &&
        at.parent.isTextblock &&
        at.parentOffset === 0 &&
        at.parent.textContent === "@" &&
        !at.parent.type.spec.code &&
        !(field !== null && !field.mention) &&
        !at.marks().some((mark) => mark.type.name === "code")
      ) {
        created.commands.setTextSelection(at.end());
      }
      syncRef.current(created, true);
    },
    onUpdate: ({ editor: updated, transaction }) => {
      onDocRef.current(storedJSON(updated) as DocNode);
      syncRef.current(updated, typedChange(transaction));
    },
    onSelectionUpdate: ({ editor: updated }) => {
      syncRef.current(updated, false);
    },
  });
  editorRef.current = editor;

  const insert = useInlineInsert({
    editor,
    editorRef,
    fieldAt: (state) => inlineFieldAt(state.selection.$from),
    statementTargets,
    pageTargets,
    pageId,
    mentions,
    notation,
    slashExtras: (needle, api) => pageRows(needle, api, () => editorRef.current, () => notationRef.current),
    previewOf,
  });
  syncRef.current = insert.sync;

  usePageNotation(editor, notation);

  useEffect(() => {
    bindPendingEdit({
      commit: () => {
        commitCommentSession();
        insert.closeField("stay");
      },
      abandon: () => {
        abandonCommentSession();
        insert.abandonField();
      },
    });
    return () => {
      bindPendingEdit(null);
    };
  }, [insert.closeField, insert.abandonField]);

  useEffect(() => {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    publishStatementNumbers(current, statementNumbers);
  }, [editor, statementNumbers]);

  useEffect(() => {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    publishFigureSources(current, figureSources);
  }, [editor, figureSources]);

  useEffect(() => {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    publishStatementTargets(current, statementTargets);
  }, [editor, statementTargets]);

  useEffect(() => {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    publishPageTargets(current, pageTargets);
  }, [editor, pageTargets]);

  usePageKeys(editor, insert);

  useEffect(() => {
    if (!editor) return;
    const keep = () => {
      if (!editor.isDestroyed) keepWritingRoom(editor.view);
    };
    keep();
    editor.on("transaction", keep);
    const observer = new ResizeObserver(keep);
    observer.observe(editor.view.dom);
    return () => {
      editor.off("transaction", keep);
      observer.disconnect();
    };
  }, [editor]);

  return (
    <>
      <ReferenceHost
        editor={editor}
        onOpenStatement={onOpenStatement}
        onOpenPage={onOpenPage}
        reveal={reveal}
        onRevealed={onRevealed}
      />
      <ReferencePreviewHost editor={editor} previewOf={previewOf} />
      {insert.overlays}
      <StatementPanelHost editor={editor} />
      <EnvironmentPanelHost editor={editor} />
      <ListPanelHost editor={editor} />
      <TableMenuHost editor={editor} />
      <EditorFrame
        editor={editor}
        editingPos={insert.session?.kind === "blockMath" ? insert.session.pos : null}
        onOpenLink={onOpenLink}
      >
        <EditorContent editor={editor} />
      </EditorFrame>
    </>
  );
}
