/**
 * The rows of the reference menu, and the transactions that insert a choice.
 * The open page's statements come first. A word of the search keeps a row
 * when it occurs in the head, the name, an alias, or the page title.
 * The pages follow the statements, and a word keeps a page when it occurs in
 * its head or its title.
 */

import type { Node as ProseNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { pageHead, type PageTarget, type PageTargets } from "../../../blocks/page-ref/targets.ts";
import { environmentWord } from "../../../notation/notation.ts";
import type { StatementTarget, StatementTargets } from "../statement/index.ts";

const rowLimit = 30;

/**
 * The slash deletion and the reference inserted from that menu share this
 * value. The history plugin then keeps them as one undo step, so one undo
 * restores the slash. The at-sign insertion does not use it: that replacement
 * is already one transaction.
 */
const referenceComposition = Symbol("reference");

export function statementHead(target: StatementTarget): string {
  const word = environmentWord(target.kind);
  if (target.numeral === "") return word;
  return `${word} ${target.numeral}`;
}

export function referenceQueryWords(query: string): string[] {
  return query
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .map((word) => word.toLowerCase());
}

function statementMatches(target: StatementTarget, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const fields = [
    statementHead(target).toLowerCase(),
    target.nameText.toLowerCase(),
    target.pageTitle.toLowerCase(),
    ...target.aliases.map((alias) => alias.toLowerCase()),
  ];
  return words.every((word) => fields.some((field) => field.includes(word)));
}

/** Statements the menu can offer, the open page first, in book order within each run. */
export function orderedStatements(targets: StatementTargets, pageId: string, query: string): StatementTarget[] {
  const words = referenceQueryWords(query);
  const first: StatementTarget[] = [];
  const rest: StatementTarget[] = [];
  for (const target of targets.values()) {
    if (!statementMatches(target, words)) continue;
    if (pageId !== "" && target.pageId === pageId) first.push(target);
    else rest.push(target);
  }
  return [...first, ...rest].slice(0, rowLimit);
}

function pageMatches(target: PageTarget, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const fields = [pageHead(target).toLowerCase(), target.title.toLowerCase()];
  return words.every((word) => fields.some((field) => field.includes(word)));
}

/** Pages the menu can offer, in the order of the sidebar. */
export function orderedPages(targets: PageTargets, query: string): PageTarget[] {
  const words = referenceQueryWords(query);
  const found: PageTarget[] = [];
  for (const target of targets.values()) {
    if (found.length === rowLimit) break;
    if (pageMatches(target, words)) found.push(target);
  }
  return found;
}

/**
 * Deletes the slash and leaves the caret there.
 * The keystroke that typed the slash stays its own undo step. The composition
 * mark lets the later reference join this deletion.
 */
export function slashDeletion(state: EditorState, range: { from: number; to: number }): Transaction {
  const tr = closeHistory(state.tr.delete(range.from, range.to));
  tr.setMeta("composition", referenceComposition);
  const near = Math.min(range.from, tr.doc.content.size);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(near)));
}

/** Replaces `range`, or inserts at the caret when the slash was already removed. */
export function referenceInsertion(
  state: EditorState,
  id: string,
  range: { from: number; to: number } | null,
  join: boolean,
): Transaction | null {
  const type = state.schema.nodes.statementRef;
  if (!type) return null;
  return place(state, type.create({ target: id, form: "full" }), range, join);
}

/** Inserts a page reference as `referenceInsertion` inserts a statement reference. */
export function pageInsertion(
  state: EditorState,
  id: string,
  range: { from: number; to: number } | null,
  join: boolean,
): Transaction | null {
  const type = state.schema.nodes.pageRef;
  if (!type) return null;
  return place(state, type.create({ target: id, form: "full" }), range, join);
}

/** Replaces the at sign with a mention. The keystroke that typed it stays its own step. */
export function mentionInsertion(
  state: EditorState,
  id: string,
  range: { from: number; to: number },
): Transaction | null {
  const type = state.schema.nodes.mention;
  if (!type) return null;
  return place(state, type.create({ id }), range, false);
}

function place(
  state: EditorState,
  node: ProseNode,
  range: { from: number; to: number } | null,
  join: boolean,
): Transaction | null {
  try {
    const pos = range ? range.from : state.selection.from;
    let tr = state.tr;
    tr = range ? tr.replaceWith(range.from, range.to, node) : tr.insert(pos, node);
    tr.doc.check();
    const after = Math.min(pos + node.nodeSize, tr.doc.content.size);
    tr = tr.setSelection(TextSelection.near(tr.doc.resolve(after), 1));
    if (join) return tr.setMeta("composition", referenceComposition);
    return closeHistory(tr);
  } catch {
    return null;
  }
}
