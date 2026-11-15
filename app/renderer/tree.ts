/**
 * Describe one page move that turns `before` into `after`.
 * Titles are ignored. The result is null when the ids differ, an id is
 * repeated, the trees are equal, or no single move produces `after`.
 * One reorder can be described by more than one move: swapping two siblings
 * is moving either of them onto the other's index. The first such page in
 * `before` is the one returned.
 */

import type { PageMove, PageNode } from "../contract.ts";

type Placement = {
  parentId: string | null;
  index: number;
  childIds: readonly string[];
};

type IndexedTree = {
  placements: Map<string, Placement>;
  siblings: Map<string | null, readonly string[]>;
};

function byCodeUnit(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
}

function removeId(ids: readonly string[], id: string): string[] {
  return ids.filter((candidate) => candidate !== id);
}

function insertId(ids: readonly string[], index: number, id: string): string[] {
  const next = [...ids];
  next.splice(index, 0, id);
  return next;
}

function indexTree(nodes: readonly PageNode[]): IndexedTree | null {
  const placements = new Map<string, Placement>();
  const siblings = new Map<string | null, readonly string[]>();

  const visit = (list: readonly PageNode[], parentId: string | null): boolean => {
    const childIds: string[] = [];
    for (let index = 0; index < list.length; index += 1) {
      const node = list[index];
      if (node === undefined || placements.has(node.id)) {
        return false;
      }
      childIds.push(node.id);
      placements.set(node.id, {
        parentId,
        index,
        childIds: node.children.map((child) => child.id),
      });
    }
    siblings.set(parentId, childIds);
    for (const node of list) {
      if (!visit(node.children, node.id)) {
        return false;
      }
    }
    return true;
  };

  if (!visit(nodes, null)) {
    return null;
  }
  return { placements, siblings };
}

function sameMembers(before: IndexedTree, after: IndexedTree): boolean {
  if (before.placements.size !== after.placements.size) {
    return false;
  }
  const left = [...before.placements.keys()].sort(byCodeUnit);
  const right = [...after.placements.keys()].sort(byCodeUnit);
  return sameIds(left, right);
}

function isCandidate(id: string, before: IndexedTree, after: IndexedTree): boolean {
  const origin = before.placements.get(id);
  const landing = after.placements.get(id);
  if (origin === undefined || landing === undefined) {
    return false;
  }
  const relocated = origin.parentId !== landing.parentId || origin.index !== landing.index;
  return relocated && sameIds(origin.childIds, landing.childIds);
}

function explainsMove(id: string, before: IndexedTree, after: IndexedTree): boolean {
  const origin = before.placements.get(id);
  const landing = after.placements.get(id);
  if (origin === undefined || landing === undefined) {
    return false;
  }
  const oldParent = origin.parentId;
  const newParent = landing.parentId;
  if (oldParent === newParent) {
    const inserted = insertId(removeId(before.siblings.get(oldParent) ?? [], id), landing.index, id);
    if (!sameIds(inserted, after.siblings.get(oldParent) ?? [])) {
      return false;
    }
  } else {
    const oldWithout = removeId(before.siblings.get(oldParent) ?? [], id);
    if (!sameIds(after.siblings.get(oldParent) ?? [], oldWithout)) {
      return false;
    }
    const inserted = insertId(before.siblings.get(newParent) ?? [], landing.index, id);
    if (!sameIds(after.siblings.get(newParent) ?? [], inserted)) {
      return false;
    }
  }
  for (const [parent, siblings] of before.siblings) {
    if (parent === oldParent || parent === newParent) {
      continue;
    }
    const landed = after.siblings.get(parent);
    if (landed === undefined || !sameIds(siblings, landed)) {
      return false;
    }
  }
  for (const parent of after.siblings.keys()) {
    if (!before.siblings.has(parent)) {
      return false;
    }
  }
  return true;
}

export function movedPage(
  before: readonly PageNode[],
  after: readonly PageNode[],
): PageMove | null {
  const left = indexTree(before);
  const right = indexTree(after);
  if (left === null || right === null || !sameMembers(left, right)) {
    return null;
  }
  const matches: PageMove[] = [];
  for (const id of left.placements.keys()) {
    if (!isCandidate(id, left, right) || !explainsMove(id, left, right)) {
      continue;
    }
    const placement = right.placements.get(id);
    if (placement === undefined) {
      continue;
    }
    matches.push({
      id,
      parentId: placement.parentId,
      index: placement.index,
    });
  }
  const match = matches[0];
  if (match === undefined) {
    return null;
  }
  return match;
}
