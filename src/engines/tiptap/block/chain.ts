/**
 * The bars beside the blocks that can be dragged.
 * A direct child of the document has a bar. A block inside a statement, an
 * environment, a quotation, or a list has one too, and so does each block that
 * holds it. The name of a statement has none, and the head of an environment
 * has none. A paragraph that is the whole of a list item has none: the item
 * is that line. The chain is outermost first.
 */

import { Extension } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Plugin, type EditorState, type Selection, type Transaction } from "@tiptap/pm/state";
import { dropPoint } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";

export type BarTarget = { pos: number; depth: number; nodeName: string; edgePos: number };

const hostNames = new Set([
  "statement",
  "environment",
  "blockquote",
  "bulletList",
  "orderedList",
  "taskList",
  "listItem",
  "taskItem",
]);

function isHost(node: ProseNode): boolean {
  return hostNames.has(node.type.name);
}

/** A child that draws a bar of its own. The name does not, and neither does the single paragraph of an item. */
function shownChild(parent: ProseNode, child: ProseNode): boolean {
  if (!isHost(parent) || !child.isBlock) return false;
  if (parent.type.name === "statement") return child.type.name !== "statementName";
  if (parent.type.name === "environment") return child.type.name !== "environmentHead";
  const item = parent.type.name === "listItem" || parent.type.name === "taskItem";
  if (item && parent.childCount === 1 && child.type.name === "paragraph") return false;
  return true;
}

function childHolding(parentPos: number, parent: ProseNode, pos: number): { pos: number; node: ProseNode } | null {
  let childPos = parentPos + 1;
  for (let index = 0; index < parent.childCount; index += 1) {
    const child = parent.child(index);
    const end = childPos + child.nodeSize;
    if (pos >= childPos && pos < end) return { pos: childPos, node: child };
    childPos = end;
  }
  return null;
}

function topBlock(doc: ProseNode, pos: number): { pos: number; node: ProseNode } | null {
  const at = doc.resolve(pos);
  if (at.depth >= 1) return { pos: at.before(1), node: at.node(1) };
  const after = at.nodeAfter;
  if (after) return { pos, node: after };
  return null;
}

/** The draggable blocks at `pos`, outermost first. */
export function blockBarChain(doc: ProseNode, pos: number): BarTarget[] {
  if (pos < 0 || pos > doc.content.size) return [];
  const top = topBlock(doc, pos);
  if (!top) return [];
  const chain: BarTarget[] = [{ pos: top.pos, depth: 1, nodeName: top.node.type.name, edgePos: top.pos }];
  let parentPos = top.pos;
  let parent = top.node;
  while (isHost(parent)) {
    const child = childHolding(parentPos, parent, pos);
    if (!child || !shownChild(parent, child.node)) break;
    chain.push({
      pos: child.pos,
      depth: chain.length + 1,
      nodeName: child.node.type.name,
      edgePos: top.pos,
    });
    parentPos = child.pos;
    parent = child.node;
  }
  return chain;
}

/** The draggable blocks named by the selection, outermost first. */
export function focusBarChain(doc: ProseNode, selection: Selection): BarTarget[] {
  if (selection instanceof NodeSelection) return blockBarChain(doc, selection.from);
  return blockBarChain(doc, selection.head);
}

/** The bar of the block that holds a selected block, when the selection has a bar of its own. */
export function holdingBar(doc: ProseNode, selection: NodeSelection): number | null {
  const chain = blockBarChain(doc, selection.from);
  const own = chain.find((bar) => bar.pos === selection.from);
  if (!own || own.depth === 1) return null;
  return chain.find((bar) => bar.depth === own.depth - 1)?.pos ?? null;
}

/**
 * Moves the only body block of a statement or an environment out of it.
 * The block that held it is deleted in the same transaction. The result is
 * null when the drop would land inside that block, or when the schema refuses the move.
 */
export function relocateOnlyBody(state: EditorState, statementPos: number, dropPos: number): Transaction | null {
  const statement = state.doc.nodeAt(statementPos);
  if (
    !statement ||
    (statement.type.name !== "statement" && statement.type.name !== "environment") ||
    statement.childCount !== 2
  ) {
    return null;
  }
  const body = statement.child(1);
  const statementEnd = statementPos + statement.nodeSize;
  const point = dropPoint(state.doc, dropPos, new Slice(Fragment.from(body), 0, 0));
  if (point == null || (point > statementPos && point < statementEnd)) return null;
  let tr = state.tr.delete(statementPos, statementEnd);
  const mapped = tr.mapping.map(point);
  tr = tr.insert(mapped, body);
  try {
    tr.doc.check();
  } catch {
    return null;
  }
  return tr.setSelection(NodeSelection.create(tr.doc, mapped));
}

/** A drop of the only body block of a statement or an environment deletes that block and moves the body. */
export const OnlyBodyDrop = Extension.create({
  name: "onlyBodyDrop",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDrop(view, event, _slice, moved) {
            if (!moved) return false;
            const dragging = view.dragging as { node?: NodeSelection } | null;
            const selected = dragging?.node;
            if (!(selected instanceof NodeSelection)) return false;
            const at = selected.$from;
            const parentName = at.parent.type.name;
            if (
              (parentName !== "statement" && parentName !== "environment") ||
              at.parent.childCount !== 2 ||
              at.index() !== 1
            ) {
              return false;
            }
            const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (!coords) return false;
            const tr = relocateOnlyBody(view.state, at.before(), coords.pos);
            if (!tr) return false;
            view.dispatch(tr);
            view.dragging = null;
            return true;
          },
        },
      }),
    ];
  },
});

export function blockDom(view: EditorView, pos: number): HTMLElement | null {
  const node = view.nodeDOM(pos);
  return node instanceof HTMLElement ? node : null;
}
