/**
 * The page index a host publishes for one editor.
 * The map is not part of the document, and it is not an undo step.
 * This plugin does not draw.
 */

import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";

/**
 * One page of the notebook.
 * `numeral` is the spelled number, or empty when the page has none. `word`
 * names the level of a numbered page, and it is empty when `numeral` is.
 * `title` is the title the sidebar shows.
 */
export type PageTarget = {
  readonly id: string;
  readonly title: string;
  readonly word: string;
  readonly numeral: string;
};

/** The pages of a notebook, in the order of the sidebar. Iteration follows that order. */
export type PageTargets = ReadonlyMap<string, PageTarget>;

const emptyTargets: PageTargets = new Map();

export const pageTargetsKey = new PluginKey<PageTargets>("pageTargets");

function sameTarget(left: PageTarget, right: PageTarget): boolean {
  return (
    left.id === right.id && left.title === right.title && left.word === right.word && left.numeral === right.numeral
  );
}

function sameTargets(left: PageTargets, right: PageTargets): boolean {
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

export function pageTargetsPlugin(): Plugin<PageTargets> {
  return new Plugin({
    key: pageTargetsKey,
    state: {
      init: () => emptyTargets,
      apply(tr, value) {
        const meta = tr.getMeta(pageTargetsKey);
        if (meta instanceof Map) return meta;
        return value;
      },
    },
  });
}

/** The index last published, or an empty map when the plugin is absent. */
export function readPageTargets(state: EditorState): PageTargets {
  return pageTargetsKey.getState(state) ?? emptyTargets;
}

/**
 * Store `targets` and dispatch one transaction.
 * An unchanged map, including its order, is left as it is.
 */
export function publishPageTargets(editor: Editor, targets: PageTargets): void {
  if (editor.isDestroyed) return;
  if (pageTargetsKey.getState(editor.state) === undefined) return;
  if (sameTargets(readPageTargets(editor.state), targets)) return;
  const stored = new Map(targets);
  editor.view.dispatch(editor.state.tr.setMeta(pageTargetsKey, stored).setMeta("addToHistory", false));
}

/** The level word and the number of a numbered page, and the title of any other page. */
export function pageHead(target: PageTarget): string {
  if (target.numeral === "") return target.title;
  if (target.word === "") return target.numeral;
  return `${target.word} ${target.numeral}`;
}
