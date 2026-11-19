/**
 * The page a statement reference opens.
 * `show` is false when the current tab already shows that page.
 */

import { pageAddress } from "./address.ts";
import type { StatementTargets } from "./targets.ts";

export function statementDestination(
  targets: StatementTargets,
  id: string,
  where: "current" | "new-tab",
  notebookId: string,
  currentAddress: string | null,
): { address: string; title: string; reveal: string; show: boolean } | null {
  const target = targets.get(id);
  if (target === undefined) return null;
  const address = pageAddress(notebookId, target.pageId);
  return {
    address,
    title: target.pageTitle,
    reveal: id,
    show: where !== "current" || currentAddress !== address,
  };
}
