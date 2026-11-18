/**
 * The TipTap view shared by the lab and the product window.
 * Mentions, the slash menu, and the formula source are drawn here, outside the
 * editor element, so the editor's own keys do not take them.
 */

import type { JSONContent } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { Dropdown, Search, type DropdownEntry } from "phereclus";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { publishStatementNumbers } from "../../blocks/statement/index.ts";
import type { DocNode } from "../../document/node.ts";
import type { StatementKind } from "../../numbering/index.ts";
import { EditorFrame } from "./block-bars.tsx";
import { tiptapExtensions } from "./extensions.ts";
import { isImeKey, handleEditorKey } from "./keys.ts";
import fieldStyles from "./math-field.module.scss";
import { MathSource, type MathSession } from "./math-field.tsx";
import "./math.scss";
import {
  bindMathOpen,
  clearPreview,
  commitMath,
  insertMath,
  isMathName,
  latexRenders,
  showPreview,
  slashRange,
  type MathKind,
} from "./math.ts";
import { bindPendingEdit } from "./pending.ts";
import { insertStatement } from "./statements.ts";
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

const commands: { key: string; label: string; kind: MathKind }[] = [
  { key: "inline", label: "Inline math", kind: "inlineMath" },
  { key: "block", label: "Block math", kind: "blockMath" },
];

const statementCommands: { key: string; label: string; kind: StatementKind }[] = [
  { key: "theorem", label: "Theorem", kind: "theorem" },
  { key: "definition", label: "Definition", kind: "definition" },
  { key: "lemma", label: "Lemma", kind: "lemma" },
];

const emptyStatementNumbers: ReadonlyMap<string, string> = new Map();

export function TiptapEditor({
  doc,
  onDoc,
  mentions = [],
  statementNumbers = emptyStatementNumbers,
}: {
  doc: DocNode;
  onDoc: (doc: DocNode) => void;
  mentions?: readonly { id: string }[];
  statementNumbers?: ReadonlyMap<string, string>;
}) {
  const onDocRef = useRef(onDoc);
  onDocRef.current = onDoc;
  const mentionsRef = useRef(mentions);
  mentionsRef.current = mentions;
  const atMention = (text: string) => text.endsWith("@") && mentionsRef.current.length > 0;

  const [mentionOpen, setMentionOpen] = useState(false);
  const mentionRef = useRef(false);
  mentionRef.current = mentionOpen;
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashAt, setSlashAt] = useState<{ x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");
  const slashRef = useRef(false);
  slashRef.current = slashOpen;
  const slashWas = useRef(false);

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

  const editor = useEditor({
    immediatelyRender: false,
    extensions: tiptapExtensions({ nodeViews: true }),
    content: doc as JSONContent,
    onCreate: ({ editor: created }) => {
      publishStatementNumbers(created, numbersRef.current);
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

  function syncMenus(current: Editor) {
    const text = current.state.selection.$from.parent.textContent;
    setMentionOpen(atMention(text));
    if (sessionRef.current) {
      setSlashOpen(false);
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

  function closeField(place: "stay" | "after") {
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
    if (kind === "blockMath" && current.state.selection.$from.parent.type.name === "statementName") return;
    const pos = insertMath(current, kind);
    if (pos == null) return;
    openAt(pos);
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

  function chooseStatement(kind: StatementKind) {
    const current = editorRef.current;
    if (!current) return;
    if (sessionRef.current) closeField("stay");
    const range = slashRange(current.state);
    setSlashOpen(false);
    setQuery("");
    if (!range) return;
    const pos = insertStatement(current, kind, range);
    if (pos == null) return;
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
      current &&
      !current.isDestroyed
    ) {
      current.view.focus();
    }
    slashWas.current = slashOpen;
  }, [slashOpen]);

  useEffect(() => {
    bindMathOpen((pos) => openAtRef.current(pos));
    bindPendingEdit({
      commit: () => closeRef.current("stay"),
      abandon: () => abandonRef.current(),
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
    if (!editor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isImeKey(event) && event.code === "KeyE" && event.metaKey && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        if (sessionRef.current) closeField("after");
        const inName = editor.state.selection.$from.parent.type.name === "statementName";
        if (!(event.shiftKey && inName)) begin(event.shiftKey ? "blockMath" : "inlineMath");
        setMentionOpen(false);
        setSlashOpen(false);
        return;
      }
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
      const used = handleEditorKey(editor, event, {
        mention: mentionRef.current,
        mentionId: mentionsRef.current[0]?.id,
      });
      if (used) setMentionOpen(false);
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]);

  const needle = query.trim().toLowerCase();
  const matches = (label: string) => label.toLowerCase().includes(needle);
  const inName = editor?.state.selection.$from.parent.type.name === "statementName";
  const mathItems = commands
    .filter((command) => matches(command.label) && (!inName || command.kind === "inlineMath"))
    .map((command) => ({ key: command.key, label: command.label, onSelect: () => choose(command.kind) }));
  const statementItems = inName
    ? []
    : statementCommands
        .filter((command) => matches(command.label))
        .map((command) => ({ key: command.key, label: command.label, onSelect: () => chooseStatement(command.kind) }));
  const items: DropdownEntry[] = [...mathItems];
  if (statementItems.length > 0) {
    items.push({ key: "statements", label: "Statements", items: statementItems });
  }

  return (
    <>
      {mentionOpen ? (
        <ul data-testid="mention-menu">
          {mentions.map((mention) => (
            <li key={mention.id}>{mention.id}</li>
          ))}
        </ul>
      ) : null}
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
      {editor && session ? (
        <MathSource
          editor={editor}
          session={session}
          source={source}
          error={error}
          onSource={onSource}
          onLeave={closeField}
        />
      ) : null}
      <EditorFrame editor={editor} editingPos={session?.kind === "blockMath" ? session.pos : null}>
        <EditorContent editor={editor} />
      </EditorFrame>
    </>
  );
}
