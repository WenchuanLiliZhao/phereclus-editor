/**
 * A statement is a direct child of the document.
 * A transaction that would nest one is refused. A statement pasted into a
 * statement is unwrapped into its body blocks.
 */

import { Fragment, Slice, type Node as ProseNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import { statementNumbersPlugin } from "./numbers.ts";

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

export function statementGuard(): Plugin {
  return new Plugin({
    filterTransaction(tr) {
      if (!tr.docChanged) return true;
      return !nested(tr.doc);
    },
    props: {
      transformPasted(slice, view) {
        if (!insideStatement(view.state)) return slice;
        return new Slice(Fragment.from(unwrapFragment(slice.content)), 0, 0);
      },
    },
  });
}
