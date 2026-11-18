/**
 * The bars beside the blocks that can be dragged.
 * A draggable block is a direct child of the document, or a direct child of a
 * statement other than its name. The chain is the blocks the pointer or the
 * selection names, outermost first.
 */

import { Extension } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Plugin, type EditorState, type Selection, type Transaction } from "@tiptap/pm/state";
import { dropPoint } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";

export type BarTarget = { pos: number; depth: 1 | 2; nodeName: string };

function childChain(statementPos: number, statement: ProseNode, pos: number): BarTarget[] {
  const statementTarget: BarTarget = { pos: statementPos, depth: 1, nodeName: "statement" };
  let childPos = statementPos + 1;
  for (let index = 0; index < statement.childCount; index += 1) {
    const child = statement.child(index);
    const end = childPos + child.nodeSize;
    if (pos >= childPos && pos < end) {
      if (child.type.name === "statementName") return [statementTarget];
      return [statementTarget, { pos: childPos, depth: 2, nodeName: child.type.name }];
    }
    childPos = end;
  }
  return [statementTarget];
}

/** The draggable blocks at `pos`, outermost first. */
export function blockBarChain(doc: ProseNode, pos: number): BarTarget[] {
  if (pos < 0 || pos > doc.content.size) return [];
  const at = doc.resolve(pos);
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.name === "statement") {
      return childChain(at.before(depth), at.node(depth), pos);
    }
  }
  if (at.depth >= 1) {
    return [{ pos: at.before(1), depth: 1, nodeName: at.node(1).type.name }];
  }
  const after = at.nodeAfter;
  if (after) return [{ pos, depth: 1, nodeName: after.type.name }];
  return [];
}

/** The draggable blocks named by the selection, outermost first. */
export function focusBarChain(doc: ProseNode, selection: Selection): BarTarget[] {
  if (selection instanceof NodeSelection) {
    const at = selection.$from;
    if (at.parent.type.name === "doc") {
      return [{ pos: selection.from, depth: 1, nodeName: selection.node.type.name }];
    }
    if (at.parent.type.name === "statement" && selection.node.type.name !== "statementName") {
      return [
        { pos: at.before(), depth: 1, nodeName: "statement" },
        { pos: selection.from, depth: 2, nodeName: selection.node.type.name },
      ];
    }
  }
  return blockBarChain(doc, selection.head);
}

/**
 * Moves the only body block of a statement out of it.
 * The statement is deleted in the same transaction. The result is null when
 * the drop would land inside that statement, or when the schema refuses the move.
 */
export function relocateOnlyBody(state: EditorState, statementPos: number, dropPos: number): Transaction | null {
  const statement = state.doc.nodeAt(statementPos);
  if (!statement || statement.type.name !== "statement" || statement.childCount !== 2) return null;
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

/** A drop of a statement's only body block deletes the statement and moves the block. */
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
            if (at.parent.type.name !== "statement" || at.parent.childCount !== 2 || at.index() !== 1) return false;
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
