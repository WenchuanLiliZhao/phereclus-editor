/**
 * The slash menu, the reference menu, and the formula source.
 * A host says which place the caret is in. A place that holds only inline
 * content does not receive the host's block rows.
 * The menus are drawn outside the editor, so the editor's own keys do not take them.
 */

import type { Editor } from "@tiptap/core";
import { NodeSelection, type EditorState } from "@tiptap/pm/state";
import { Dropdown, type DropdownEntry } from "../../../components/dropdown";
import { Search } from "../../../components/search";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { NotebookNotation } from "../../../notation/notation.ts";
import { addFootnote, footnoteAllowed } from "../comment/footnote.ts";
import type { InlineField } from "../inline/index.ts";
import { isImeKey } from "../shared/dom.ts";
import { QuietTrigger } from "../shared/quiet-trigger.tsx";
import fieldStyles from "../shared/quiet-trigger.module.scss";
import { MathSource } from "../math/field.tsx";
import { useMathSession } from "../math/session.ts";
import { atRange, slashRange } from "./triggers.ts";
import { insertMath, type MathKind, type MathLeave } from "../math/insert.ts";
import { bindMathOpen, isMathName } from "../math/index.ts";
import { slashDeletion } from "../reference/menu.ts";
import { useReferencePicker } from "../reference/picker.tsx";
import type { PreviewOf } from "../reference/preview.tsx";
import { isGroup, isNamedItem, rankedByQuery } from "./rank.ts";
import type { StatementTargets } from "../statement/index.ts";
import type { PageTargets } from "../../../blocks/page-ref/targets.ts";

export type { MathKind, MathLeave };

const emptyPageTargets: PageTargets = new Map();

export type InsertApi = {
  closeSlash: () => void;
  closeField: (place: MathLeave) => void;
  chooseMath: (kind: MathKind) => void;
  suppressSlashFocus: () => void;
  closeReference: () => void;
};

type InsertFns = {
  sync: (editor: Editor, typed: boolean) => void;
  mathKey: (event: KeyboardEvent) => boolean;
  mathEnter: (event: KeyboardEvent) => boolean;
  closeField: (place: MathLeave) => void;
  abandonField: () => void;
  openAt: (pos: number) => void;
  closeReference: () => void;
  closeSlash: () => void;
  suppressSlashFocus: () => void;
  chooseMath: (kind: MathKind) => void;
};

export function useInlineInsert({
  editor,
  editorRef,
  fieldAt,
  statementTargets,
  pageTargets = emptyPageTargets,
  pageId,
  mentions = [],
  notation,
  slashExtras,
  previewOf,
}: {
  editor: Editor | null;
  editorRef: { current: Editor | null };
  fieldAt: (state: EditorState) => InlineField | null;
  statementTargets: StatementTargets;
  pageTargets?: PageTargets;
  pageId: string;
  mentions?: readonly { id: string }[];
  notation: NotebookNotation;
  slashExtras?: (needle: string, api: InsertApi) => DropdownEntry[];
  previewOf?: PreviewOf;
}) {
  const fieldAtRef = useRef(fieldAt);
  fieldAtRef.current = fieldAt;
  const extrasRef = useRef(slashExtras);
  extrasRef.current = slashExtras;
  const closeMenus = useRef(() => {});

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashAt, setSlashAt] = useState<{ x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");
  const slashRef = useRef(false);
  slashRef.current = slashOpen;
  const slashWas = useRef(false);
  const slashFocusHold = useRef(false);

  const math = useMathSession(editorRef, fieldAtRef, closeMenus);

  function closeSlash() {
    setSlashOpen(false);
    setQuery("");
  }

  const field = editor ? fieldAt(editor.state) : null;
  const ref = useReferencePicker({
    editorRef,
    fieldAtRef,
    closeSlash,
    atRange,
    slashRange,
    field,
    mentions,
    statementTargets,
    pageTargets,
    pageId,
    previewOf,
  });
  closeMenus.current = () => {
    setSlashOpen(false);
    ref.closeReference();
  };

  /** `typed` is true when typing changed the document; nothing else opens a closed menu. */
  function sync(current: Editor, typed: boolean) {
    if (math.sessionRef.current) {
      setSlashOpen(false);
      ref.closeReference();
      return;
    }
    const range = slashRange(current.state);
    const opening = range != null && (typed || slashRef.current);
    if (opening && !slashRef.current) setQuery("");
    setSlashOpen(opening);
    if (opening) {
      const coords = current.view.coordsAtPos(current.state.selection.from);
      setSlashAt({ x: coords.left, y: coords.bottom });
    }
    // The slash row already removed its mark. Selection changes must not close that menu.
    if (ref.refSourceRef.current === "slash") return;
    ref.syncAt(current, typed);
  }

  function chooseMath(kind: MathKind) {
    const current = editorRef.current;
    if (!current) return;
    const range = slashRange(current.state);
    closeSlash();
    if (!range) return;
    if (kind === "blockMath" && fieldAtRef.current(current.state) !== null) return;
    const pos = insertMath(current, kind, range);
    if (pos != null) math.openAt(pos);
  }

  function mathKey(event: KeyboardEvent): boolean {
    if (isImeKey(event) || event.code !== "KeyE" || !event.metaKey || event.altKey || event.ctrlKey) return false;
    event.preventDefault();
    event.stopPropagation();
    const current = editorRef.current;
    if (math.sessionRef.current) math.closeField("after");
    const here = current ? fieldAtRef.current(current.state) : null;
    if (!(event.shiftKey && here)) math.begin(event.shiftKey ? "blockMath" : "inlineMath");
    ref.closeReference();
    setSlashOpen(false);
    return true;
  }

  function mathEnter(event: KeyboardEvent): boolean {
    const current = editorRef.current;
    if (!current) return false;
    if (event.target instanceof Element && event.target.closest("[data-testid='math-source']")) return false;
    const selected = current.state.selection;
    if (
      !isImeKey(event) &&
      event.key === "Enter" &&
      !math.sessionRef.current &&
      selected instanceof NodeSelection &&
      isMathName(selected.node.type.name)
    ) {
      event.preventDefault();
      event.stopPropagation();
      math.openAt(selected.from);
      return true;
    }
    return false;
  }

  const impl = useRef<InsertFns>(null as unknown as InsertFns);
  impl.current = {
    sync,
    mathKey,
    mathEnter,
    closeField: math.closeField,
    abandonField: math.abandonField,
    openAt: math.openAt,
    closeReference: ref.closeReference,
    closeSlash,
    suppressSlashFocus: () => {
      slashFocusHold.current = true;
    },
    chooseMath,
  };
  const stable = useRef<InsertFns | null>(null);
  if (stable.current === null) {
    stable.current = {
      sync: (current, typed) => impl.current.sync(current, typed),
      mathKey: (event) => impl.current.mathKey(event),
      mathEnter: (event) => impl.current.mathEnter(event),
      closeField: (place) => impl.current.closeField(place),
      abandonField: () => impl.current.abandonField(),
      openAt: (pos) => impl.current.openAt(pos),
      closeReference: () => impl.current.closeReference(),
      closeSlash: () => impl.current.closeSlash(),
      suppressSlashFocus: () => impl.current.suppressSlashFocus(),
      chooseMath: (kind) => impl.current.chooseMath(kind),
    };
  }
  const api = stable.current;

  useLayoutEffect(() => {
    const current = editorRef.current;
    if (slashWas.current && !slashOpen && !math.sessionRef.current && !slashFocusHold.current && current && !current.isDestroyed) {
      current.view.focus();
    }
    slashFocusHold.current = false;
    slashWas.current = slashOpen;
  }, [slashOpen, editorRef, math.sessionRef]);

  useLayoutEffect(() => {
    const current = editorRef.current;
    if (ref.refWas.current && !ref.refOpen && !math.sessionRef.current && current && !current.isDestroyed) {
      current.view.focus();
    }
    ref.refWas.current = ref.refOpen;
  }, [ref.refOpen, ref.refWas, editorRef, math.sessionRef]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    bindMathOpen(editor, (pos) => impl.current.openAt(pos));
    return () => {
      bindMathOpen(editor, null);
      cancelAnimationFrame(math.frame.current);
    };
  }, [editor, math.frame]);

  const needle = query.trim().toLowerCase();
  const matches = (label: string) => label.toLowerCase().includes(needle);
  const inline =
    matches("Inline math")
      ? [{ key: "inline", label: "Inline math", onSelect: () => api.chooseMath("inlineMath") }]
      : [];
  const reference =
    field?.reference !== false && matches("Reference")
      ? [{ key: "reference", label: "Reference", onSelect: ref.chooseReference }]
      : [];
  const live = editorRef.current;
  const footnote =
    field !== null && live && footnoteAllowed(live.state) && matches("Footnote")
      ? [
          {
            key: "footnote",
            label: "Footnote",
            onSelect: () => {
              const current = editorRef.current;
              if (!current || current.isDestroyed) return;
              const range = slashRange(current.state);
              if (!range || !footnoteAllowed(current.state)) return;
              api.suppressSlashFocus();
              current.view.dispatch(slashDeletion(current.state, range));
              api.closeSlash();
              addFootnote(current);
            },
          },
        ]
      : [];
  const extras = field === null && extrasRef.current ? extrasRef.current(needle, api) : [];
  const flat = rankedByQuery([...inline, ...reference, ...footnote, ...extras.filter(isNamedItem)], needle);
  const items: DropdownEntry[] = [...flat, ...extras.filter(isGroup)];

  const overlays = (
    <>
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
      {ref.overlay}
      {editor && math.session ? (
        <MathSource
          editor={editor}
          session={math.session}
          source={math.source}
          error={math.error}
          macros={notation.macros}
          onSource={math.onSource}
          onLeave={api.closeField}
        />
      ) : null}
    </>
  );

  return { ...api, session: math.session, overlays };
}
