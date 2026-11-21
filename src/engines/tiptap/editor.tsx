/**
 * The TipTap view shared by the lab and the product window.
 * Mentions, the slash menu, the reference menu, and the formula source are
 * drawn here, outside the editor element, so the editor's own keys do not take them.
 */

import type { JSONContent } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { Dropdown, Search, type DropdownEntry } from "phereclus";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { publishStatementNumbers } from "../../blocks/statement/index.ts";
import type { DocNode } from "../../document/node.ts";
import {
  bindCustomLabels,
  bindFormLabels,
  bindStatementWords,
  builtinEnvironments,
  builtinForms,
  defaultNotation,
  formKindSet,
  macroPreface,
  presetMarks,
  statementKindSet,
  statementWord,
  type NotebookNotation,
} from "../../notation/notation.ts";
import { bindListLabels } from "../../notation/lists.ts";
import { EditorFrame } from "./block-bars.tsx";
import { abandonCommentSession, addComment, commentTarget, commitCommentSession } from "./comment.ts";
import { tiptapExtensions } from "./extensions.ts";
import { isImeKey, handleEditorKey } from "./keys.ts";
import fieldStyles from "./math-field.module.scss";
import { setFormulaMacros } from "./math-face.ts";
import { MathSource, type MathSession } from "./math-field.tsx";
import { ListPanelHost } from "./list-panel.tsx";
import { insertList } from "./lists.ts";
import { StatementPanelHost } from "./statement-panel.tsx";
import "./block-range.scss";
import "./inline-focus.scss";
import "./math.scss";
import {
  atRange,
  bindMathOpen,
  clearPreview,
  commitMath,
  insertMath,
  isMathName,
  latexRenders,
  showPreview,
  slashRange,
  repaintFormulas,
  type MathKind,
  type MathLeave,
} from "./math.ts";
import { keepWritingRoom } from "./reading-room.ts";
import "./reading-room.scss";
import { bindPendingEdit } from "./pending.ts";
import rowStyles from "./reference-menu.module.scss";
import {
  mentionInsertion,
  orderedStatements,
  referenceInsertion,
  referenceQueryWords,
  slashDeletion,
  statementHead,
} from "./reference-menu.ts";
import { insertEnvironment, insertQed, type QedKind } from "./environments.ts";
import { insertFigure, type FigureSources } from "./figure.ts";
import { publishFigureSources } from "../../blocks/figure/index.ts";
import {
  caretInBody,
  insertStatement,
  openedSelection,
  publishStatementTargets,
  type StatementTarget,
  type StatementTargets,
} from "./statements.ts";
import { ReferenceHost } from "./reference-host.tsx";
import { storedJSON } from "./stored.ts";

function QuietTrigger() {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    // The menu focuses its trigger after Escape and after a choice. This
    // button only satisfies the trigger type, so that focus would leave the
    // editor or the source field.
    node.focus = () => undefined;
  }, []);
  return <button ref={ref} type="button" className={fieldStyles.trigger} tabIndex={-1} aria-hidden />;
}

function ReferenceLabel({ target }: { target: StatementTarget }) {
  const name = target.nameText === "" ? "" : ` (${target.nameText})`;
  return (
    <span>
      {statementHead(target)}
      {name}
      {target.pageTitle === "" ? null : <span className={rowStyles.pageTitle}> {target.pageTitle}</span>}
    </span>
  );
}

const commands: { key: string; label: string; kind: MathKind }[] = [
  { key: "inline", label: "Inline math", kind: "inlineMath" },
  { key: "block", label: "Block math", kind: "blockMath" },
];

/* A label that is the search stands before one that only begins with it, and that before one that only contains it. */
function queryRank(label: string, needle: string): number {
  const text = label.toLowerCase();
  if (text === needle) return 0;
  if (needle.length > 0 && text.startsWith(needle)) return 1;
  return 2;
}

function rankedByQuery<T extends { label: string }>(items: readonly T[], needle: string): T[] {
  if (needle === "") return [...items];
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => queryRank(left.item.label, needle) - queryRank(right.item.label, needle) || left.index - right.index)
    .map((entry) => entry.item);
}

const emptyStatementNumbers: ReadonlyMap<string, string> = new Map();
const emptyStatementTargets: StatementTargets = new Map();
const emptyNotation: NotebookNotation = defaultNotation();
const readyFigures: FigureSources = { settled: true, urls: new Map(), programs: new Map(), sheet: "" };

export function TiptapEditor({
  doc,
  onDoc,
  mentions = [],
  statementNumbers = emptyStatementNumbers,
  statementTargets = emptyStatementTargets,
  notation = emptyNotation,
  figureSources = readyFigures,
  pageId = "",
  onOpenStatement,
  onOpenLink,
  reveal = null,
  onRevealed,
}: {
  doc: DocNode;
  onDoc: (doc: DocNode) => void;
  mentions?: readonly { id: string }[];
  statementNumbers?: ReadonlyMap<string, string>;
  statementTargets?: StatementTargets;
  notation?: NotebookNotation;
  figureSources?: FigureSources;
  pageId?: string;
  onOpenStatement?: (id: string, where: "current" | "new-tab") => void;
  onOpenLink?: (url: string) => void;
  reveal?: string | null;
  onRevealed?: () => void;
}) {
  const onDocRef = useRef(onDoc);
  onDocRef.current = onDoc;
  const onOpenStatementRef = useRef(onOpenStatement);
  onOpenStatementRef.current = onOpenStatement;
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const onRevealedRef = useRef(onRevealed);
  onRevealedRef.current = onRevealed;
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashAt, setSlashAt] = useState<{ x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");
  const slashRef = useRef(false);
  slashRef.current = slashOpen;
  const slashWas = useRef(false);
  const [refOpen, setRefOpen] = useState(false);
  const [refAt, setRefAt] = useState<{ x: number; y: number } | null>(null);
  const [refQuery, setRefQuery] = useState("");
  const [refSource, setRefSource] = useState<"at" | "slash" | null>(null);
  const refOpenRef = useRef(false);
  refOpenRef.current = refOpen;
  const refSourceRef = useRef<"at" | "slash" | null>(null);
  refSourceRef.current = refSource;
  const refWas = useRef(false);
  const dismissedAt = useRef<string | null>(null);
  const commentHold = useRef(false);

  const [session, setSession] = useState<MathSession | null>(null);
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  const sessionRef = useRef<MathSession | null>(null);
  sessionRef.current = session;
  const sourceRef = useRef("");
  const lastGood = useRef("");
  const leaving = useRef(false);
  const frame = useRef(0);
  const editorRef = useRef<Editor | null>(null);
  const numbersRef = useRef(statementNumbers);
  numbersRef.current = statementNumbers;
  const targetsRef = useRef(statementTargets);
  targetsRef.current = statementTargets;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: tiptapExtensions({ nodeViews: true }),
    content: doc as JSONContent,
    onCreate: ({ editor: created }) => {
      publishStatementNumbers(created, numbersRef.current);
      publishStatementTargets(created, targetsRef.current);
      const opened = openedSelection(created.state);
      if (opened) created.view.dispatch(created.state.tr.setSelection(opened));
      const at = created.state.selection.$from;
      // A stored at sign opens the menu only with the caret at its end. A document
      // opened on that sign leaves the caret there.
      if (
        created.state.selection.empty &&
        at.parent.isTextblock &&
        at.parentOffset === 0 &&
        at.parent.textContent === "@" &&
        !at.parent.type.spec.code &&
        at.parent.type.name !== "statementName" &&
        at.parent.type.name !== "environmentHead" &&
        !at.marks().some((mark) => mark.type.name === "code")
      ) {
        created.commands.setTextSelection(at.end());
      }
      syncMenus(created);
    },
    onUpdate: ({ editor: updated }) => {
      onDocRef.current(storedJSON(updated) as DocNode);
      syncMenus(updated);
    },
    onSelectionUpdate: ({ editor: updated }) => {
      syncMenus(updated);
    },
  });
  editorRef.current = editor;

  useLayoutEffect(() => {
    bindCustomLabels(notation.environments);
    bindStatementWords(notation.words);
    bindFormLabels(notation.forms);
    bindListLabels(notation.lists);
    setFormulaMacros(macroPreface(notation.macros));
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
    repaintFormulas(editor.view.dom);
  }, [editor, notation]);

  function closeReference() {
    const current = editorRef.current;
    if (refSourceRef.current === "at" && current && !current.isDestroyed) {
      const at = atRange(current.state);
      // Escape returns focus here. The at sign is still a menu range, and that focus must not open the menu again.
      dismissedAt.current = at ? `${at.from}:${at.to}` : null;
    } else {
      dismissedAt.current = null;
    }
    refSourceRef.current = null;
    setRefOpen(false);
    setRefSource(null);
  }

  function pointAt(current: Editor) {
    const coords = current.view.coordsAtPos(current.state.selection.from);
    setRefAt({ x: coords.left, y: coords.bottom });
  }

  function syncMenus(current: Editor) {
    if (sessionRef.current) {
      setSlashOpen(false);
      closeReference();
      return;
    }
    const range = slashRange(current.state);
    const opening = range != null;
    if (opening && !slashRef.current) setQuery("");
    setSlashOpen(opening);
    if (range) {
      const coords = current.view.coordsAtPos(current.state.selection.from);
      setSlashAt({ x: coords.left, y: coords.bottom });
    }
    // The slash row already removed its mark. Selection changes must not close that menu.
    if (refSourceRef.current === "slash") return;
    const at = atRange(current.state);
    if (!at) {
      dismissedAt.current = null;
      closeReference();
      return;
    }
    if (dismissedAt.current === `${at.from}:${at.to}`) return;
    dismissedAt.current = null;
    if (!refOpenRef.current) setRefQuery("");
    refSourceRef.current = "at";
    setRefSource("at");
    setRefOpen(true);
    pointAt(current);
  }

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
    setSlashOpen(false);
    closeReference();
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
    const parentName = current.state.selection.$from.parent.type.name;
    if (kind === "blockMath" && (parentName === "statementName" || parentName === "environmentHead")) return;
    const pos = insertMath(current, kind);
    if (pos == null) return;
    openAt(pos);
  }

  function chooseFigure() {
    const current = editorRef.current;
    if (!current) return;
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    insertFigure(current, range);
  }

  function chooseList(kind: "bulletList" | "orderedList") {
    const current = editorRef.current;
    if (!current) return;
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    insertList(current, kind, range);
  }

  function choose(kind: MathKind) {
    const current = editorRef.current;
    if (!current) return;
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    const pos = insertMath(current, kind, range);
    if (pos != null) openAt(pos);
  }

  function chooseStatement(kind: string) {
    const current = editorRef.current;
    if (!current) return;
    if (sessionRef.current) closeField("stay");
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    const pos = insertStatement(current, kind, range, statementKindSet(notation.environments));
    if (pos == null) return;
    current.view.focus();
  }

  function chooseEnvironment(kind: string) {
    const current = editorRef.current;
    if (!current) return;
    if (sessionRef.current) closeField("stay");
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    const pos = insertEnvironment(current, kind, range, formKindSet(notation.forms));
    if (pos == null) return;
    current.view.focus();
  }

  function chooseQed(kind: QedKind) {
    const current = editorRef.current;
    if (!current) return;
    if (sessionRef.current) closeField("stay");
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    if (!insertQed(current, kind, range)) return;
    current.view.focus();
  }

  function chooseComment() {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    const parentName = current.state.selection.$from.parent.type.name;
    if (parentName === "statementName" || parentName === "environmentHead") return;
    const range = slashRange(current.state);
    if (!range) return;
    commentHold.current = true;
    current.view.dispatch(slashDeletion(current.state, range));
    const pos = commentTarget(current.state.doc, current.state.selection);
    setSlashOpen(false);
    setQuery("");
    if (pos == null) return;
    addComment(current, pos);
  }

  function chooseReference() {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    const parentName = current.state.selection.$from.parent.type.name;
    if (parentName === "statementName" || parentName === "environmentHead") return;
    const range = slashRange(current.state);
    if (!range) return;
    refSourceRef.current = "slash";
    current.view.dispatch(slashDeletion(current.state, range));
    setSlashOpen(false);
    setQuery("");
    setRefQuery("");
    setRefSource("slash");
    setRefOpen(true);
    pointAt(current);
    current.view.focus();
  }

  function chooseTarget(id: string) {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    const fromSlash = refSourceRef.current === "slash";
    const range = fromSlash ? null : atRange(current.state);
    if (!fromSlash && range == null) return;
    const tr = referenceInsertion(current.state, id, range, fromSlash);
    if (!tr) return;
    current.view.dispatch(tr);
    closeReference();
    current.view.focus();
  }

  function chooseMention(id: string) {
    const current = editorRef.current;
    if (!current || current.isDestroyed || refSourceRef.current !== "at") return;
    const range = atRange(current.state);
    if (!range) return;
    const tr = mentionInsertion(current.state, id, range);
    if (!tr) return;
    current.view.dispatch(tr);
    closeReference();
    current.view.focus();
  }

  const openAtRef = useRef(openAt);
  const closeRef = useRef(closeField);
  const abandonRef = useRef(abandonField);
  openAtRef.current = openAt;
  closeRef.current = closeField;
  abandonRef.current = abandonField;

  useLayoutEffect(() => {
    const current = editorRef.current;
    if (
      slashWas.current &&
      !slashOpen &&
      !sessionRef.current &&
      !commentHold.current &&
      current &&
      !current.isDestroyed
    ) {
      current.view.focus();
    }
    commentHold.current = false;
    slashWas.current = slashOpen;
  }, [slashOpen]);

  useLayoutEffect(() => {
    const current = editorRef.current;
    if (refWas.current && !refOpen && !sessionRef.current && current && !current.isDestroyed) {
      current.view.focus();
    }
    refWas.current = refOpen;
  }, [refOpen]);

  useEffect(() => {
    bindMathOpen((pos) => openAtRef.current(pos));
    bindPendingEdit({
      commit: () => {
        commitCommentSession();
        closeRef.current("stay");
      },
      abandon: () => {
        abandonCommentSession();
        abandonRef.current();
      },
    });
    return () => {
      bindMathOpen(null);
      bindPendingEdit(null);
      cancelAnimationFrame(frame.current);
    };
  }, []);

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
    if (!editor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isImeKey(event) && event.code === "KeyM" && event.altKey && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
        const pos = commentTarget(editor.state.doc, editor.state.selection);
        if (pos == null) return;
        event.preventDefault();
        event.stopPropagation();
        commentHold.current = true;
        setSlashOpen(false);
        closeReference();
        addComment(editor, pos);
        return;
      }
      if (!isImeKey(event) && event.code === "KeyE" && event.metaKey && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        if (sessionRef.current) closeField("after");
        const parentName = editor.state.selection.$from.parent.type.name;
        const inHead = parentName === "statementName" || parentName === "environmentHead";
        if (!(event.shiftKey && inHead)) begin(event.shiftKey ? "blockMath" : "inlineMath");
        closeReference();
        setSlashOpen(false);
        return;
      }
      /* The source field keeps its own keys. A character deleted there is a
         character deleted in the source, including the character that empties it. */
      if (event.target instanceof Element && event.target.closest("[data-testid='math-source']")) return;
      const selected = editor.state.selection;
      if (
        !isImeKey(event) &&
        event.key === "Enter" &&
        !sessionRef.current &&
        selected instanceof NodeSelection &&
        isMathName(selected.node.type.name)
      ) {
        event.preventDefault();
        event.stopPropagation();
        openAt(selected.from);
        return;
      }
      handleEditorKey(editor, event, { mention: false });
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]);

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

  const needle = query.trim().toLowerCase();
  const matches = (label: string) => label.toLowerCase().includes(needle);
  const parentName = editor?.state.selection.$from.parent.type.name;
  const inHead = parentName === "statementName" || parentName === "environmentHead";
  // The body holds a fixed list of blocks. A statement and an environment are not on it.
  const inBody = editor != null && caretInBody(editor.state);
  const mathItems = commands
    .filter((command) => matches(command.label) && (!inHead || command.kind === "inlineMath"))
    .map((command) => ({ key: command.key, label: command.label, onSelect: () => choose(command.kind) }));
  const statementItems = inHead || inBody
    ? []
    : [...builtinEnvironments, ...notation.environments]
        .map((command) => ({
          key: command.id,
          label: statementWord(command.id, notation),
          onSelect: () => chooseStatement(command.id),
        }))
        .filter((command) => matches(command.label));
  const referenceRow =
    !inHead && matches("Reference")
      ? [{ key: "reference", label: "Reference", onSelect: chooseReference }]
      : [];
  const commentRow =
    !inHead && matches("Add Comment") ? [{ key: "comment", label: "Add Comment", onSelect: chooseComment }] : [];
  const environmentItems = inHead || inBody
    ? []
    : [...builtinForms, ...notation.forms]
        .filter((command) => matches(command.label))
        .map((command) => ({
          key: command.id,
          label: command.label,
          onSelect: () => chooseEnvironment(command.id),
        }));
  const qedItems = inHead
    ? []
    : presetMarks
        .filter((command) => matches(command.name))
        .map((command) => ({
          key: command.name,
          label: command.name,
          onSelect: () => chooseQed(command.name === "qedstep" ? "step" : "end"),
        }));
  const listItems = inHead
    ? []
    : [
        { key: "itemize", label: "Itemize", onSelect: () => chooseList("bulletList") },
        { key: "enumerate", label: "Enumerate", onSelect: () => chooseList("orderedList") },
      ].filter((command) => matches(command.label));
  const figureItems = inHead
    ? []
    : [
        { key: "circle", label: "Circle", onSelect: chooseFigure },
      ].filter((command) => matches(command.label));
  const items: DropdownEntry[] = rankedByQuery([...mathItems, ...referenceRow, ...commentRow], needle);
  if (listItems.length > 0) {
    items.push({ key: "lists", label: "Lists", items: rankedByQuery(listItems, needle) });
  }
  if (figureItems.length > 0) {
    items.push({ key: "figures", label: "Figures", items: rankedByQuery(figureItems, needle) });
  }
  if (statementItems.length > 0) {
    items.push({ key: "statements", label: "Statements", items: rankedByQuery(statementItems, needle) });
  }
  if (environmentItems.length > 0) {
    items.push({ key: "environments", label: "Environments", items: rankedByQuery(environmentItems, needle) });
  }
  if (qedItems.length > 0) {
    items.push({ key: "marks", label: "Marks", items: rankedByQuery(qedItems, needle) });
  }

  const refWords = referenceQueryWords(refQuery);
  const referenceItems: DropdownEntry[] = [];
  // Mentions belong to the at sign still in the text. The slash row does not offer them.
  // They stand first so the first arrow from the search takes one. The product passes none.
  if (refSource === "at") {
    const mentionItems = mentions
      .filter((mention) => refWords.every((word) => mention.id.toLowerCase().includes(word)))
      .map((mention) => ({
        key: `mention:${mention.id}`,
        label: mention.id,
        onSelect: () => chooseMention(mention.id),
      }));
    if (mentionItems.length > 0) referenceItems.push({ key: "mentions", label: "Mentions", items: mentionItems });
  }
  const rows = orderedStatements(statementTargets, pageId, refQuery);
  referenceItems.push({
    key: "statements",
    label: "Statements",
    items:
      rows.length > 0
        ? rows.map((target) => ({
            key: target.id,
            label: <ReferenceLabel target={target} />,
            onSelect: () => chooseTarget(target.id),
          }))
        : [{ key: "no-statements", label: "No statements", disabled: true }],
  });

  return (
    <>
      <ReferenceHost
        editor={editor}
        onOpenStatement={onOpenStatement}
        reveal={reveal}
        onRevealed={onRevealed}
      />
      {slashOpen && slashAt ? (
        <div className={fieldStyles.host}>
          <Dropdown
            open
            at={slashAt}
            onOpenChange={(open) => {
              if (!open) setSlashOpen(false);
            }}
            trigger={<QuietTrigger />}
            head={<Search edge="none" value={query} onChange={setQuery} placeholder="Search" />}
            items={items}
          />
        </div>
      ) : null}
      {refOpen && refAt ? (
        <div className={fieldStyles.host}>
          <Dropdown
            open
            at={refAt}
            onOpenChange={(open) => {
              if (!open) closeReference();
            }}
            trigger={<QuietTrigger />}
            head={<Search edge="none" value={refQuery} onChange={setRefQuery} placeholder="Search" />}
            items={referenceItems}
          />
        </div>
      ) : null}
      {editor && session ? (
        <MathSource
          editor={editor}
          session={session}
          source={source}
          error={error}
          macros={notation.macros}
          onSource={onSource}
          onLeave={closeField}
        />
      ) : null}
      <StatementPanelHost editor={editor} />
      <ListPanelHost editor={editor} />
      <EditorFrame
        editor={editor}
        editingPos={session?.kind === "blockMath" ? session.pos : null}
        onOpenLink={onOpenLink}
      >
        <EditorContent editor={editor} />
      </EditorFrame>
    </>
  );
}
