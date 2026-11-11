import type { Node } from "@tiptap/pm/model";

export function childNodes(doc: Node): Node[] {
  const nodes: Node[] = [];
  doc.forEach((child) => {
    nodes.push(child);
  });
  return nodes;
}

/** An empty paragraph an editor appends so the caret has somewhere to sit. */
export function isEmptyParagraph(node: Node): boolean {
  return node.type.name === "paragraph" && node.content.size === 0;
}

/** Position of the first text inside top-level block `index`. */
export function insertPos(doc: Node, index: number): number {
  let before = 0;
  for (let i = 0; i < index; i += 1) before += doc.child(i).nodeSize;
  return firstTextPos(doc.child(index), before);
}

function firstTextPos(node: Node, before: number): number {
  if (node.isTextblock || node.isAtom || node.childCount === 0) {
    return node.isAtom ? before : before + 1;
  }
  return firstTextPos(node.child(0), before + 1);
}
