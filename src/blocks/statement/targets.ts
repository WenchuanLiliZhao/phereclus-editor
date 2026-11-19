/**
 * The statement index a host publishes for one editor.
 * The map is not part of the document, and it is not an undo step.
 * This plugin does not draw.
 */

import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import type { StatementKind } from "../../numbering/index.ts";

export type NameRun = { readonly text: string } | { readonly latex: string };

/**
 * One statement in the notebook index.
 * `numeral` is the spelled number, or empty when the statement has none.
 * `nameText` is the name in order, and a formula is its LaTeX source.
 */
export type StatementTarget = {
  readonly id: string;
  readonly kind: StatementKind;
  readonly numeral: string;
  readonly name: readonly NameRun[];
  readonly nameText: string;
  readonly aliases: readonly string[];
  readonly pageId: string;
  readonly pageTitle: string;
};

/** The statements of a notebook, in book order. Iteration follows that order. */
export type StatementTargets = ReadonlyMap<string, StatementTarget>;

const emptyTargets: StatementTargets = new Map();

export const statementTargetsKey = new PluginKey<StatementTargets>("statementTargets");

export function isAliasList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** The alias words in `value`. A value that is not a list of strings is an empty list. */
export function aliasesOf(value: unknown): string[] {
  if (!isAliasList(value)) return [];
  return [...value];
}

function sameRun(left: NameRun, right: NameRun): boolean {
  if ("text" in left) return "text" in right && left.text === right.text;
  return "latex" in right && left.latex === right.latex;
}

function sameRuns(left: readonly NameRun[], right: readonly NameRun[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index];
    const b = right[index];
    if (a === undefined || b === undefined || !sameRun(a, b)) return false;
  }
  return true;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function sameTarget(left: StatementTarget, right: StatementTarget): boolean {
  return (
    left.id === right.id &&
    left.kind === right.kind &&
    left.numeral === right.numeral &&
    left.nameText === right.nameText &&
    left.pageId === right.pageId &&
    left.pageTitle === right.pageTitle &&
    sameRuns(left.name, right.name) &&
    sameStrings(left.aliases, right.aliases)
  );
}

function sameTargets(left: StatementTargets, right: StatementTargets): boolean {
  if (left.size !== right.size) return false;
  const order = right.keys();
  for (const [id, target] of left) {
    const step = order.next();
    if (step.done || step.value !== id) return false;
    const other = right.get(id);
    if (other === undefined || !sameTarget(target, other)) return false;
  }
  return true;
}

export function statementTargetsPlugin(): Plugin<StatementTargets> {
  return new Plugin({
    key: statementTargetsKey,
    state: {
      init: () => emptyTargets,
      apply(tr, value) {
        const meta = tr.getMeta(statementTargetsKey);
        if (meta instanceof Map) return meta;
        return value;
      },
    },
  });
}

/** The index last published, or an empty map when the plugin is absent. */
export function readStatementTargets(state: EditorState): StatementTargets {
  return statementTargetsKey.getState(state) ?? emptyTargets;
}

/**
 * Store `targets` and dispatch one transaction.
 * An unchanged map, including its order, is left as it is.
 */
export function publishStatementTargets(editor: Editor, targets: StatementTargets): void {
  if (editor.isDestroyed) return;
  const current = readStatementTargets(editor.state);
  if (sameTargets(current, targets)) return;
  const stored = new Map(targets);
  editor.view.dispatch(editor.state.tr.setMeta(statementTargetsKey, stored).setMeta("addToHistory", false));
}
