import { describe, expect, test } from "vitest";
import type { PageNode } from "../contract.ts";
import { movedPage } from "./tree.ts";

function node(id: string, children: PageNode[] = []): PageNode {
  return { id, title: id, children };
}

describe("movedPage", () => {
  test("treats a reorder as the one page that moved", () => {
    const before = [node("A"), node("B"), node("C")];
    const after = [node("C"), node("A"), node("B")];
    expect(movedPage(before, after)).toEqual({ id: "C", parentId: null, index: 0 });
  });

  test("moves a nested page onto the root", () => {
    const before = [node("A", [node("D")]), node("B")];
    const after = [node("A"), node("D"), node("B")];
    expect(movedPage(before, after)).toEqual({ id: "D", parentId: null, index: 1 });
  });

  test("describes a swap of two siblings", () => {
    const before = [node("A", [node("C")]), node("B")];
    const after = [node("B"), node("A", [node("C")])];
    expect(movedPage(before, after)).toEqual({ id: "A", parentId: null, index: 1 });
  });

  test("moves a page under a sibling", () => {
    const before = [node("A"), node("B")];
    const after = [node("B", [node("A")])];
    expect(movedPage(before, after)).toEqual({ id: "A", parentId: "B", index: 0 });
  });

  test("returns null for identical trees", () => {
    const tree = [node("A", [node("D")]), node("B")];
    expect(movedPage(tree, tree)).toBeNull();
    expect(movedPage(tree, [node("A", [node("D")]), node("B")])).toBeNull();
    expect(
      movedPage(
        [{ id: "A", title: "One", children: [] }],
        [{ id: "A", title: "Two", children: [] }],
      ),
    ).toBeNull();
  });

  test("returns null for two unrelated reorders", () => {
    const before = [
      node("A", [node("D"), node("E"), node("F"), node("G")]),
      node("B"),
      node("C"),
    ];
    const after = [
      node("C"),
      node("A", [node("E"), node("D"), node("G"), node("F")]),
      node("B"),
    ];
    expect(movedPage(before, after)).toBeNull();
  });

  test("returns null when an id is added or removed", () => {
    expect(movedPage([node("A")], [node("A"), node("B")])).toBeNull();
    expect(movedPage([node("A"), node("B")], [node("A")])).toBeNull();
  });

  test("returns null when an id is repeated", () => {
    expect(movedPage([node("A"), node("A")], [node("A")])).toBeNull();
    expect(movedPage([node("A")], [node("A"), node("A")])).toBeNull();
  });
});
