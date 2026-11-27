/**
 * The reference menu.
 * An at sign in the text opens it, and so does the slash row named Reference.
 * Choosing a statement, a page, or a mention writes it and closes the menu.
 * The statement or the page on the lit row is previewed beside the menu.
 */

import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import { Dropdown, type DropdownEntry } from "../../../components/dropdown";
import { Search } from "../../../components/search";
import { useCallback, useRef, useState } from "react";
import { MenuPreview, type PreviewOf, type ReferenceAim } from "./preview.tsx";
import type { InlineField } from "../inline/index.ts";
import { QuietTrigger } from "../shared/quiet-trigger.tsx";
import fieldStyles from "../shared/quiet-trigger.module.scss";
import { pageHead, type PageTarget, type PageTargets } from "../../../blocks/page-ref/targets.ts";
import {
  mentionInsertion,
  orderedPages,
  orderedStatements,
  pageInsertion,
  referenceInsertion,
  referenceQueryWords,
  slashDeletion,
  statementHead,
} from "./menu.ts";
import rowStyles from "./menu.module.scss";
import type { StatementTarget, StatementTargets } from "../statement/index.ts";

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

/** A numbered page reads as its reference reads, and its title follows. A page with no number is its title. */
function PageLabel({ target }: { target: PageTarget }) {
  if (target.numeral === "") return <span>{target.title}</span>;
  return (
    <span>
      {pageHead(target)}
      <span className={rowStyles.pageTitle}> {target.title}</span>
    </span>
  );
}

/** The target a row of the menu names. A mention and the disabled row name none. */
function aimOfRow(key: string | null): ReferenceAim | null {
  if (key === null || key.startsWith("mention:") || key === "no-statements") return null;
  if (key.startsWith("page:")) return { kind: "page", id: key.slice("page:".length) };
  return { kind: "statement", id: key };
}

export function useReferencePicker({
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
}: {
  editorRef: { current: Editor | null };
  fieldAtRef: { current: (state: EditorState) => InlineField | null };
  closeSlash: () => void;
  atRange: (state: EditorState) => { from: number; to: number } | null;
  slashRange: (state: EditorState) => { from: number; to: number } | null;
  field: InlineField | null;
  mentions: readonly { id: string }[];
  statementTargets: StatementTargets;
  pageTargets: PageTargets;
  pageId: string;
  previewOf?: PreviewOf;
}) {
  const [refOpen, setRefOpen] = useState(false);
  const [lit, setLit] = useState<ReferenceAim | null>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const menuPanel = useCallback(() => headRef.current?.closest<HTMLElement>("[role='menu']") ?? null, []);
  const [refAt, setRefAt] = useState<{ x: number; y: number } | null>(null);
  const [refQuery, setRefQuery] = useState("");
  const [refSource, setRefSource] = useState<"at" | "slash" | null>(null);
  const refOpenRef = useRef(false);
  refOpenRef.current = refOpen;
  const refSourceRef = useRef<"at" | "slash" | null>(null);
  refSourceRef.current = refSource;
  const refWas = useRef(false);
  const dismissedAt = useRef<string | null>(null);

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

  function syncAt(current: Editor, typed: boolean) {
    const at = atRange(current.state);
    if (!at) {
      dismissedAt.current = null;
      closeReference();
      return;
    }
    if (!typed && !refOpenRef.current) return;
    if (dismissedAt.current === `${at.from}:${at.to}`) return;
    dismissedAt.current = null;
    if (!refOpenRef.current) setRefQuery("");
    refSourceRef.current = "at";
    setRefSource("at");
    setRefOpen(true);
    pointAt(current);
  }

  function chooseReference() {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    if (fieldAtRef.current(current.state)?.reference === false) return;
    const range = slashRange(current.state);
    if (!range) return;
    refSourceRef.current = "slash";
    current.view.dispatch(slashDeletion(current.state, range));
    closeSlash();
    setRefQuery("");
    setRefSource("slash");
    setRefOpen(true);
    pointAt(current);
    current.view.focus();
  }

  function chooseTarget(id: string, insertion: typeof referenceInsertion) {
    const current = editorRef.current;
    if (!current || current.isDestroyed) return;
    const fromSlash = refSourceRef.current === "slash";
    const range = fromSlash ? null : atRange(current.state);
    if (!fromSlash && range == null) return;
    const tr = insertion(current.state, id, range, fromSlash);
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

  const refWords = referenceQueryWords(refQuery);
  const allowMention = field === null || field.mention;
  const referenceItems: DropdownEntry[] = [];
  // Mentions belong to the at sign still in the text. The slash row does not offer them.
  // They stand first so the first arrow from the search takes one. The product passes none.
  if (refSource === "at" && allowMention) {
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
  const pages = orderedPages(pageTargets, refQuery);
  // An empty group is omitted. When both are empty, the menu still holds the one disabled row.
  if (rows.length > 0 || pages.length === 0) {
    referenceItems.push({
      key: "statements",
      label: "Statements",
      items:
        rows.length > 0
          ? rows.map((target) => ({
              key: target.id,
              label: <ReferenceLabel target={target} />,
              onSelect: () => chooseTarget(target.id, referenceInsertion),
            }))
          : [{ key: "no-statements", label: "No statements", disabled: true }],
    });
  }
  if (pages.length > 0) {
    referenceItems.push({
      key: "pages",
      label: "Pages",
      items: pages.map((target) => ({
        key: `page:${target.id}`,
        label: <PageLabel target={target} />,
        onSelect: () => chooseTarget(target.id, pageInsertion),
      })),
    });
  }

  const overlay =
    refOpen && refAt ? (
      <div className={fieldStyles.host}>
        <Dropdown
          open
          at={refAt}
          onOpenChange={(open) => {
            if (!open) closeReference();
          }}
          onActiveChange={(key) => setLit(aimOfRow(key))}
          trigger={<QuietTrigger />}
          head={
            <span ref={headRef} className={rowStyles.head}>
              <Search edge="none" value={refQuery} onChange={setRefQuery} placeholder="Search" />
            </span>
          }
          items={referenceItems}
        />
        <MenuPreview host={editorRef.current} aim={lit} previewOf={previewOf} menu={menuPanel} />
      </div>
    ) : null;

  return { refOpen, refWas, refSourceRef, closeReference, syncAt, chooseReference, overlay };
}
