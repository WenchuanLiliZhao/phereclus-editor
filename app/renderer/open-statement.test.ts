/**
 * Opening a statement reference.
 * A missing id does nothing. The current page only reveals. Any other page opens.
 */

import { describe, expect, test } from "vitest";
import { pageAddress } from "./address.ts";
import { statementDestination } from "./open-statement.ts";
import type { StatementTarget, StatementTargets } from "./targets.ts";

const notebookId = "nb";

function target(id: string, pageId: string, title: string): StatementTarget {
  return {
    id,
    kind: "theorem",
    numeral: "",
    name: [],
    nameText: "",
    aliases: [],
    pageId,
    pageTitle: title,
  };
}

function index(): StatementTargets {
  return new Map([
    ["a", target("a", "curves", "Curves")],
    ["b", target("b", "surfaces", "Surfaces")],
  ]);
}

describe("statementDestination", () => {
  test("returns null when the id is missing", () => {
    const current = pageAddress(notebookId, "curves");
    expect(statementDestination(index(), "missing", "current", notebookId, current)).toBeNull();
  });

  test("only reveals when the current tab already shows the page", () => {
    const current = pageAddress(notebookId, "curves");
    expect(statementDestination(index(), "a", "current", notebookId, current)).toEqual({
      address: current,
      title: "Curves",
      reveal: "a",
      show: false,
    });
  });

  test("opens a statement on another page", () => {
    const current = pageAddress(notebookId, "curves");
    expect(statementDestination(index(), "b", "current", notebookId, current)).toEqual({
      address: pageAddress(notebookId, "surfaces"),
      title: "Surfaces",
      reveal: "b",
      show: true,
    });
  });

  test("opens a new tab of the page that is already shown", () => {
    const current = pageAddress(notebookId, "curves");
    expect(statementDestination(index(), "a", "new-tab", notebookId, current)).toEqual({
      address: current,
      title: "Curves",
      reveal: "a",
      show: true,
    });
  });
});
