/**
 * The statements of one notebook, in the order of the book.
 * A page with no body contributes none of its statements. A repeated id
 * keeps the later statement, and that id stands last.
 * The function does not read the disk.
 */

import type { DocNode } from "../../src/document/node.ts";
import type { PageNode } from "../contract.ts";
import { pageAddress } from "./address.ts";
import {
  statementOccurrences,
  upgradeStatements,
  type StatementTarget,
  type StatementTargets,
} from "../../src/engines/tiptap/statements.ts";

export type { StatementTarget, StatementTargets };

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
