/**
 * A statement is a direct child of the document.
 * A transaction that would nest one is refused. A statement pasted into a
 * statement is unwrapped into its body blocks. A move keeps every id. A copy
 * draws a new id when that id is still held, including a second copy of an id
 * in the same paste. An empty id is left as it is.
 */

import { Fragment, Slice, type Node as ProseNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { drawStatementId } from "./id.ts";
import { statementNumbersPlugin } from "./numbers.ts";
import { statementForm } from "./reference.ts";
import { isAliasList, readStatementTargets } from "./targets.ts";

export { statementNumbersPlugin };

function nested(doc: ProseNode): boolean {
  let found = false;
  doc.descendants((node, pos) => {
    if (found || node.type.name !== "statement") return;
    if (doc.resolve(pos).parent.type.name !== "doc") found = true;
  });
  return found;
}

function insideStatement(state: EditorState): boolean {
  const at = state.selection.$from;
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.name === "statement") return true;
  }
  return false;
}

function unwrapFragment(fragment: Fragment): ProseNode[] {
  const nodes: ProseNode[] = [];
  fragment.forEach((node) => {
    if (node.type.name === "statement") {
      node.forEach((child) => {
        if (child.type.name === "statementName") return;
        nodes.push(...unwrapFragment(Fragment.from(child)));
      });
      return;
    }
    let holdsStatement = false;
    node.descendants((child) => {
      if (child.type.name === "statement") holdsStatement = true;
    });
    if (!holdsStatement) {
      nodes.push(node);
      return;
    }
    nodes.push(node.copy(Fragment.from(unwrapFragment(node.content))));
  });
  return nodes;
}

function heldIds(view: EditorView): Set<string> {
  const held = new Set<string>();
  view.state.doc.descendants((node) => {
    if (node.type.name !== "statement") return;
    const id = node.attrs.id;
    if (typeof id === "string" && id.length > 0) held.add(id);
  });
  for (const id of readStatementTargets(view.state).keys()) {
    if (id.length > 0) held.add(id);
  }
  return held;
}

function rewriteFragment(fragment: Fragment, held: Set<string>, kept: Set<string>): Fragment {
  let changed = false;
  const nodes: ProseNode[] = [];
  fragment.forEach((node) => {
    const next = rewriteNode(node, held, kept);
    if (next !== node) changed = true;
    nodes.push(next);
  });
  if (!changed) return fragment;
  return Fragment.from(nodes);
}

function rewriteNode(node: ProseNode, held: Set<string>, kept: Set<string>): ProseNode {
  let id = typeof node.attrs.id === "string" ? node.attrs.id : "";
  let redraw = false;
  if (node.type.name === "statement") {
    redraw = id.length > 0 && (held.has(id) || kept.has(id));
    if (redraw) {
      id = drawStatementId();
      kept.add(id);
    } else if (id.length > 0) {
      kept.add(id);
    }
  }
  const content = rewriteFragment(node.content, held, kept);
  if (node.type.name !== "statement") return content === node.content ? node : node.copy(content);
  if (!redraw && content === node.content) return node;
  return node.type.create({ ...node.attrs, id }, content, node.marks);
}

/** A block-bar drag that moves sets `dragging.move`. A copy leaves it unset. */
function keepsMovedIds(view: EditorView): boolean {
  const dragging = view.dragging;
  return dragging !== null && dragging.move;
}

function rewriteIds(fragment: Fragment, view: EditorView): Fragment {
  if (keepsMovedIds(view)) return fragment;
  return rewriteFragment(fragment, heldIds(view), new Set());
}

function coerceAttrs(state: EditorState): Transaction | null {
  const fixes: { pos: number; attrs: ProseNode["attrs"] }[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name === "statement" && !isAliasList(node.attrs.aliases)) {
      fixes.push({ pos, attrs: { ...node.attrs, aliases: [] } });
      return;
    }
    if (node.type.name !== "statementRef") return;
    const form = statementForm(node.attrs.form);
    if (form === node.attrs.form) return;
    fixes.push({ pos, attrs: { ...node.attrs, form } });
  });
  if (fixes.length === 0) return null;
  let tr = state.tr;
  for (const fix of fixes) tr = tr.setNodeMarkup(fix.pos, undefined, fix.attrs);
  return tr.setMeta("addToHistory", false);
}

export function statementGuard(): Plugin {
  return new Plugin({
    filterTransaction(tr) {
      if (!tr.docChanged) return true;
      return !nested(tr.doc);
    },
    appendTransaction(transactions, _old, state) {
      if (!transactions.some((tr) => tr.docChanged)) return null;
      return coerceAttrs(state);
    },
    props: {
      transformPasted(slice, view) {
        const unwrapped = insideStatement(view.state);
        const content = unwrapped ? Fragment.from(unwrapFragment(slice.content)) : slice.content;
        const rewritten = rewriteIds(content, view);
        if (!unwrapped && rewritten === content) return slice;
        return new Slice(rewritten, unwrapped ? 0 : slice.openStart, unwrapped ? 0 : slice.openEnd);
      },
    },
  });
}
