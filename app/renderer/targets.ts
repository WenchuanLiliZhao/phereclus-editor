/**
 * The statements of one notebook, in the order of the book, and its pages.
 * A page with no body contributes none of its statements. A repeated id
 * keeps the later statement, and that id stands last.
 * The functions do not read the disk.
 */

import type { DocNode } from "../../src/document/node.ts";
import { UNTITLED_TITLE, type PageNode } from "../contract.ts";
import { pageAddress } from "./address.ts";
import {
  statementOccurrences,
  upgradeStatements,
  type PageTarget,
  type PageTargets,
  type StatementTarget,
  type StatementTargets,
} from "../../src/engines/tiptap/index.ts";
import { numberTree, pageLevel, styleOf, type BookStyle, type NumberingSettings } from "../../src/numbering/index.ts";

export type { PageTarget, PageTargets, StatementTarget, StatementTargets };

/**
 * The pages of one notebook, in the order of the sidebar.
 * A numbered page carries the word of its level and its spelled number.
 * A page with no number carries neither, and a reference to it reads as its title.
 */
export function notebookPageTargets(
  tree: readonly PageNode[],
  numbering: NumberingSettings,
  style: BookStyle,
): PageTargets {
  const spelling = styleOf(style);
  const numbers = numberTree(tree, numbering);
  const targets = new Map<string, PageTarget>();
  const walk = (pages: readonly PageNode[]) => {
    for (const page of pages) {
      const number = numbers.get(page.id) ?? null;
      const level = number === null ? null : pageLevel(number, numbering.scheme);
      const title = page.title.length === 0 ? UNTITLED_TITLE : page.title;
      targets.set(
        page.id,
        number === null || level === null
          ? { id: page.id, title, word: "", numeral: "" }
          : {
              id: page.id,
              title,
              word: spelling.pageWord(number, level),
              numeral: spelling.formatNumber(number, numbering.join),
            },
      );
      walk(page.children);
    }
  };
  walk(tree);
  return targets;
}

export function notebookTargets(
  notebookId: string,
  tree: readonly PageNode[],
  bodies: ReadonlyMap<string, DocNode>,
  numbers: ReadonlyMap<string, string>,
  allowed?: ReadonlySet<string>,
): StatementTargets {
  const targets = new Map<string, StatementTarget>();
  const walk = (pages: readonly PageNode[]) => {
    for (const page of pages) {
      const doc = bodies.get(pageAddress(notebookId, page.id));
      if (doc !== undefined) {
        for (const occurrence of statementOccurrences(upgradeStatements(doc), allowed)) {
          targets.delete(occurrence.id);
          targets.set(occurrence.id, {
            id: occurrence.id,
            kind: occurrence.kind,
            numeral: numbers.get(occurrence.id) ?? "",
            name: occurrence.name,
            nameText: occurrence.nameText,
            aliases: occurrence.aliases,
            pageId: page.id,
            pageTitle: page.title,
          });
        }
      }
      walk(page.children);
    }
  };
  walk(tree);
  return targets;
}
