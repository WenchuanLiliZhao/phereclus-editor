/**
 * A quotation.
 * The slash menu inserts one where the block that holds the caret allows it.
 * The caret is placed in the quotation's paragraph.
 */

import type { Editor } from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { Fragment, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { leaveContainer } from "../../../blocks/empty-enter.ts";
import { inlineFieldAt } from "../inline/index.ts";
import { placeBlock } from "../shared/place.ts";

/**
 * Enter in an empty paragraph leaves the quotation, one level, as an empty
 * list item leaves its list. A quotation inside a statement or an environment
 * stays inside that block. A non-empty paragraph still splits where it stands.
 */
function leaveQuote(editor: Editor): boolean {
  return leaveContainer(editor, { name: "blockquote", bodyStart: 0 });
}

/** The quotation, with Enter lifting an empty paragraph one level. */
export const PageBlockquote = Blockquote.extend({
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Enter: () => leaveQuote(this.editor),
    };
  },
});

function quoteNode(type: NodeType, paragraph: NodeType): ProseNode {
  return type.create(null, paragraph.create());
}

function caretInQuote(tr: Transaction, pos: number): Transaction | null {
  const quote = tr.doc.nodeAt(pos);
  const paragraph = quote?.firstChild;
  if (!quote || quote.type.name !== "blockquote" || !paragraph?.isTextblock) return null;
  return tr.setSelection(TextSelection.create(tr.doc, pos + 2));
}

/**
 * Whether the caret's block may hold a quotation.
 * A place that holds only inline content may not. A block may, when its
 * content list includes a quotation, either in place of the line or after it.
 */
export function quotationAllowed(state: EditorState): boolean {
  if (inlineFieldAt(state.selection.$from) !== null) return false;
  const type = state.schema.nodes.blockquote;
  const paragraph = state.schema.nodes.paragraph;
  if (!type || !paragraph) return false;
  const node = quoteNode(type, paragraph);
  const at = state.selection.$from;
  if (at.depth < 1) return false;
  const depth = at.depth - 1;
  const parent = at.node(depth);
  const index = at.index(depth);
  const fragment = Fragment.from(node);
  if (parent.canReplace(index, index + 1, fragment)) return true;
  return parent.canReplace(index + 1, index + 1, fragment);
}

/**
 * Insert a quotation and return its position.
 * A slash range is deleted. Text before the slash stays, and the quotation
 * stands after it. The result is null when the schema refuses the node.
 */
export function insertBlockquote(editor: Editor, range?: { from: number; to: number }): number | null {
  if (!quotationAllowed(editor.state)) return null;
  const type = editor.state.schema.nodes.blockquote;
  const paragraph = editor.state.schema.nodes.paragraph;
  if (!type || !paragraph) return null;
  const tr = placeBlock(editor.state, quoteNode(type, paragraph), {
    range,
    insertAfter: (selection) => !(selection instanceof TextSelection),
    opens: false,
    continues: true,
    land: caretInQuote,
  });
  if (!tr) return null;
  editor.view.dispatch(tr);
  const at = editor.state.selection.$from;
  if (at.parent.type !== paragraph || at.node(-1).type !== type) return null;
  return at.before(-1);
}
