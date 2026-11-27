/**
 * The block rows of the page's slash menu.
 * The editor and the notation are read when a row is chosen.
 */

import type { Editor } from "@tiptap/core";
import type { DropdownEntry } from "../../../components/dropdown";
import { addFootnote, footnoteAllowed } from "../comment/footnote.ts";
import { addComment, commentTarget } from "../comment/index.ts";
import { insertEnvironment, insertQed, type QedKind } from "../environment/index.ts";
import { insertFigure } from "../figure/index.ts";
import { inlineFieldAt } from "../inline/index.ts";
import type { InsertApi } from "../insert/index.tsx";
import { rankedByQuery } from "../insert/rank.ts";
import { slashRange } from "../insert/triggers.ts";
import { insertList } from "../list/index.ts";
import { insertBlockquote, quotationAllowed } from "../quote/index.ts";
import { insertTable, tableAllowed } from "../table/index.ts";
import { formKindSet, presetMarks, statementKindSet, statementWord, builtinEnvironments, builtinForms, type NotebookNotation } from "../../../notation/notation.ts";
import { slashDeletion } from "../reference/menu.ts";
import { caretInBody, insertStatement } from "../statement/index.ts";

export function pageRows(
  needle: string,
  api: InsertApi,
  editorOf: () => Editor | null,
  notationOf: () => NotebookNotation,
): DropdownEntry[] {
  const current = editorOf();
  const book = notationOf();
  const matches = (label: string) => label.toLowerCase().includes(needle);
  const inBody = current != null && caretInBody(current.state);
  const block = matches("Block math")
    ? [{ key: "block", label: "Block math", onSelect: () => api.chooseMath("blockMath") }]
    : [];
  const quotation =
    current != null && quotationAllowed(current.state) && matches("Quotation")
      ? [{ key: "quotation", label: "Quotation", onSelect: () => chooseQuotation(api) }]
      : [];
  const table =
    current != null && tableAllowed(current.state) && matches("Table")
      ? [{ key: "table", label: "Table", onSelect: () => chooseTable(api) }]
      : [];
  const comment = matches("Add Comment") ? [{ key: "comment", label: "Add Comment", onSelect: () => chooseComment(api) }] : [];
  const footnote =
    current != null && footnoteAllowed(current.state) && matches("Footnote")
      ? [{ key: "footnote", label: "Footnote", onSelect: () => chooseFootnote(api) }]
      : [];
  const statements = inBody
    ? []
    : [...builtinEnvironments, ...book.environments]
        .map((command) => ({
          key: command.id,
          label: statementWord(command.id, book),
          onSelect: () => chooseStatement(command.id, api),
        }))
        .filter((command) => matches(command.label));
  const environments = inBody
    ? []
    : [...builtinForms, ...book.forms]
        .filter((command) => matches(command.label))
        .map((command) => ({
          key: command.id,
          label: command.label,
          onSelect: () => chooseEnvironment(command.id, api),
        }));
  const marks = presetMarks
    .filter((command) => matches(command.name))
    .map((command) => ({
      key: command.name,
      label: command.name,
      onSelect: () => chooseQed(command.name === "qedstep" ? "step" : "end", api),
    }));
  const lists = [
    { key: "itemize", label: "Itemize", onSelect: () => chooseList("bulletList", api) },
    { key: "enumerate", label: "Enumerate", onSelect: () => chooseList("orderedList", api) },
  ].filter((command) => matches(command.label));
  const figures = [{ key: "circle", label: "Circle", onSelect: () => chooseFigure(api) }].filter((command) => matches(command.label));
  const items: DropdownEntry[] = [...block, ...quotation, ...table, ...comment, ...footnote];
  if (lists.length > 0) items.push({ key: "lists", label: "Lists", items: rankedByQuery(lists, needle) });
  if (figures.length > 0) items.push({ key: "figures", label: "Figures", items: rankedByQuery(figures, needle) });
  if (statements.length > 0) items.push({ key: "statements", label: "Statements", items: rankedByQuery(statements, needle) });
  if (environments.length > 0) {
    items.push({ key: "environments", label: "Environments", items: rankedByQuery(environments, needle) });
  }
  if (marks.length > 0) items.push({ key: "marks", label: "Marks", items: rankedByQuery(marks, needle) });
  return items;

  function withSlash(rowApi: InsertApi): Editor | null {
    const live = editorOf();
    if (!live) return null;
    rowApi.closeField("stay");
    return live;
  }

  function chooseFigure(rowApi: InsertApi) {
    const live = editorOf();
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    insertFigure(live, range);
  }

  function chooseQuotation(rowApi: InsertApi) {
    const live = editorOf();
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    insertBlockquote(live, range);
  }

  function chooseTable(rowApi: InsertApi) {
    const live = editorOf();
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    insertTable(live, range);
  }

  function chooseList(kind: "bulletList" | "orderedList", rowApi: InsertApi) {
    const live = editorOf();
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    insertList(live, kind, range);
  }

  function chooseStatement(kind: string, rowApi: InsertApi) {
    const live = withSlash(rowApi);
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    const pos = insertStatement(live, kind, range, statementKindSet(notationOf().environments));
    if (pos == null) return;
    live.view.focus();
  }

  function chooseEnvironment(kind: string, rowApi: InsertApi) {
    const live = withSlash(rowApi);
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    const pos = insertEnvironment(live, kind, range, formKindSet(notationOf().forms));
    if (pos == null) return;
    live.view.focus();
  }

  function chooseQed(kind: QedKind, rowApi: InsertApi) {
    const live = withSlash(rowApi);
    if (!live) return;
    const range = slashRange(live.state);
    rowApi.closeSlash();
    if (!range) return;
    if (!insertQed(live, kind, range)) return;
    live.view.focus();
  }

  function chooseComment(rowApi: InsertApi) {
    const live = editorOf();
    if (!live || live.isDestroyed) return;
    if (inlineFieldAt(live.state.selection.$from) !== null) return;
    const range = slashRange(live.state);
    if (!range) return;
    rowApi.suppressSlashFocus();
    live.view.dispatch(slashDeletion(live.state, range));
    const pos = commentTarget(live.state.doc, live.state.selection);
    rowApi.closeSlash();
    if (pos == null) return;
    addComment(live, pos);
  }

  function chooseFootnote(rowApi: InsertApi) {
    const live = editorOf();
    if (!live || live.isDestroyed) return;
    if (!footnoteAllowed(live.state)) return;
    const range = slashRange(live.state);
    if (!range) return;
    rowApi.suppressSlashFocus();
    live.view.dispatch(slashDeletion(live.state, range));
    rowApi.closeSlash();
    addFootnote(live);
  }
}
