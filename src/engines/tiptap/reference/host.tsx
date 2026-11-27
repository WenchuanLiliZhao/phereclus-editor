/**
 * The reference in the reading.
 * It binds the formula and the openers for the node views, opens the form
 * menu of a statement reference or a page reference, and reveals a
 * statement the host names.
 */

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { Dropdown, type DropdownEntry } from "../../../components/dropdown";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { bindOpenPage, pageForm, pageRefText } from "../../../blocks/page-ref/index.ts";
import { readPageTargets } from "../../../blocks/page-ref/targets.ts";
import {
  bindOpenStatement,
  bindReferenceFormula,
  statementForm,
  statementRefText,
  type FormulaPlace,
  type StatementForm,
} from "../../../blocks/statement/reference.ts";
import { readStatementTargets } from "../../../blocks/statement/targets.ts";
import { isImeKey, readingWidth } from "../shared/dom.ts";
import { QuietTrigger } from "../shared/quiet-trigger.tsx";
import fieldStyles from "../shared/quiet-trigger.module.scss";
import { drawFormula } from "../math/face.ts";

const forms = ["full", "number", "name"] as const;

const referenceTypes = new Set(["statementRef", "pageRef"]);

const tickets = new WeakMap<HTMLElement, number>();

/** A later draw of the same host drops a result that arrived for an earlier one. */
const drawReferenceFormula: FormulaPlace = (latex, host, em) => {
  const mine = (tickets.get(host) ?? 0) + 1;
  tickets.set(host, mine);
  if (latex.trim() === "") {
    host.replaceChildren();
    return;
  }
  drawFormula(latex, false, readingWidth(host), em, (drawing) => {
    if (tickets.get(host) !== mine) return;
    if (!drawing.ok) {
      host.replaceChildren(document.createTextNode(latex));
      return;
    }
    host.replaceChildren(drawing.node);
  });
};

function statementPos(editor: Editor, id: string): number | null {
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== "statement" || node.attrs.id !== id) return;
    found = pos;
    return false;
  });
  return found;
}

/** The rows of the form menu, each spelled as that form would draw the reference. */
function formLabels(editor: Editor, type: string, target: string): Record<StatementForm, string> {
  const labels = {} as Record<StatementForm, string>;
  if (type === "pageRef") {
    const page = target === "" ? undefined : readPageTargets(editor.state).get(target);
    for (const form of forms) labels[form] = pageRefText(form, page);
    return labels;
  }
  const statement = target === "" ? undefined : readStatementTargets(editor.state).get(target);
  for (const form of forms) labels[form] = statementRefText(form, statement);
  return labels;
}

export function ReferenceHost({
  editor,
  onOpenStatement,
  onOpenPage,
  reveal = null,
  onRevealed,
}: {
  editor: Editor | null;
  onOpenStatement?: (id: string, where: "current" | "new-tab") => void;
  onOpenPage?: (id: string, where: "current" | "new-tab") => void;
  reveal?: string | null;
  onRevealed?: () => void;
}) {
  const [menu, setMenu] = useState<{ pos: number; at: { x: number; y: number } } | null>(null);
  const onRevealedRef = useRef(onRevealed);
  onRevealedRef.current = onRevealed;

  useLayoutEffect(() => {
    bindReferenceFormula(drawReferenceFormula);
    bindOpenStatement(onOpenStatement ?? null);
    return () => {
      bindReferenceFormula(null);
      bindOpenStatement(null);
    };
  }, [onOpenStatement]);

  useLayoutEffect(() => {
    bindOpenPage(onOpenPage ?? null);
    return () => {
      bindOpenPage(null);
    };
  }, [onOpenPage]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    /** Enter on a selected reference opens the forms. A composition Enter, and Enter on any other selection, are left alone. */
    const onKeyDown = (event: KeyboardEvent) => {
      if (editor.isDestroyed || isImeKey(event) || event.key !== "Enter") return;
      const selected = editor.state.selection;
      if (!(selected instanceof NodeSelection) || !referenceTypes.has(selected.node.type.name)) return;
      event.preventDefault();
      event.stopPropagation();
      const coords = editor.view.coordsAtPos(selected.from);
      setMenu({ pos: selected.from, at: { x: coords.left, y: coords.bottom } });
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !reveal) return;
    const pos = statementPos(editor, reveal);
    /** The host is told only when a statement with this id is here, so a document that arrives later can still be revealed. */
    if (pos === null) return;
    const tr = editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)).scrollIntoView();
    tr.setMeta("addToHistory", false);
    editor.view.dispatch(tr);
    editor.view.focus();
    onRevealedRef.current?.();
  }, [editor, reveal]);

  function choose(form: StatementForm) {
    const place = menu;
    if (!editor || editor.isDestroyed || !place) return;
    const node = editor.state.doc.nodeAt(place.pos);
    if (!node || !referenceTypes.has(node.type.name)) {
      setMenu(null);
      return;
    }
    const present = node.type.name === "pageRef" ? pageForm(node.attrs.form) : statementForm(node.attrs.form);
    const tr = closeHistory(editor.state.tr);
    if (present !== form) tr.setNodeMarkup(place.pos, undefined, { ...node.attrs, form });
    // The reference was selected as a node. The caret now stands after it, so typing continues there.
    const after = Math.min(place.pos + node.nodeSize, tr.doc.content.size);
    tr.setSelection(TextSelection.near(tr.doc.resolve(after), 1));
    editor.view.dispatch(tr);
    editor.view.focus();
    setMenu(null);
  }

  const node = editor && menu ? editor.state.doc.nodeAt(menu.pos) : null;
  const type = node && referenceTypes.has(node.type.name) ? node.type.name : null;
  const current = type === null ? null : type === "pageRef" ? pageForm(node?.attrs.form) : statementForm(node?.attrs.form);
  const targetId = type !== null && typeof node?.attrs.target === "string" ? node.attrs.target : "";
  const labels = editor && type !== null ? formLabels(editor, type, targetId) : null;
  const items: DropdownEntry[] =
    current === null || labels === null
      ? []
      : forms.map((form) => ({
          key: form,
          label: labels[form],
          selected: form === current,
          onSelect: () => choose(form),
        }));

  if (!menu || items.length === 0) return null;
  return (
    <div className={fieldStyles.host}>
      <Dropdown
        open
        at={menu.at}
        onOpenChange={(open) => {
          if (!open) setMenu(null);
        }}
        trigger={<QuietTrigger />}
        items={items}
      />
    </div>
  );
}
