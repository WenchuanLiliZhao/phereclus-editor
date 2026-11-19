/**
 * The reference in the reading.
 * It binds the formula and the opener for the node view, opens the form
 * menu, and reveals a statement the host names.
 */

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";
import { Dropdown, type DropdownEntry } from "phereclus";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  bindOpenStatement,
  bindReferenceFormula,
  statementForm,
  statementRefText,
  type FormulaPlace,
  type StatementForm,
} from "../../blocks/statement/reference.ts";
import { readStatementTargets } from "../../blocks/statement/targets.ts";
import { isImeKey } from "./keys.ts";
import fieldStyles from "./math-field.module.scss";
import { drawFormula } from "./math-face.ts";

const forms = ["full", "number", "name"] as const;

const tickets = new WeakMap<HTMLElement, number>();

function readingWidth(target: HTMLElement): number | null {
  const reading = target.closest(".ProseMirror");
  if (!(reading instanceof HTMLElement) || !reading.isConnected) return null;
  return reading.clientWidth > 0 ? reading.clientWidth : null;
}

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

function QuietTrigger() {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    // The menu focuses its trigger after Escape and after a choice. This
    // button only satisfies the trigger type, so that focus would leave the editor.
    node.focus = () => undefined;
  }, []);
  return <button ref={ref} type="button" className={fieldStyles.trigger} tabIndex={-1} aria-hidden />;
}

export function ReferenceHost({
  editor,
  onOpenStatement,
  reveal = null,
  onRevealed,
}: {
  editor: Editor | null;
  onOpenStatement?: (id: string, where: "current" | "new-tab") => void;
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

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    /** Enter on a selected reference opens the forms. A composition Enter, and Enter on any other selection, are left alone. */
    const onKeyDown = (event: KeyboardEvent) => {
      if (editor.isDestroyed || isImeKey(event) || event.key !== "Enter") return;
      const selected = editor.state.selection;
      if (!(selected instanceof NodeSelection) || selected.node.type.name !== "statementRef") return;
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
    if (!node || node.type.name !== "statementRef") {
      setMenu(null);
      return;
    }
    if (statementForm(node.attrs.form) === form) {
      setMenu(null);
      return;
    }
    const tr = closeHistory(editor.state.tr);
    tr.setNodeMarkup(place.pos, undefined, { ...node.attrs, form });
    editor.view.dispatch(tr);
    setMenu(null);
  }

  const node = editor && menu ? editor.state.doc.nodeAt(menu.pos) : null;
  const current = node?.type.name === "statementRef" ? statementForm(node.attrs.form) : null;
  const targetId = current !== null && typeof node?.attrs.target === "string" ? node.attrs.target : "";
  const target = editor && targetId !== "" ? readStatementTargets(editor.state).get(targetId) : undefined;
  const items: DropdownEntry[] =
    current === null
      ? []
      : forms.map((form) => ({
          key: form,
          label: statementRefText(form, target),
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
