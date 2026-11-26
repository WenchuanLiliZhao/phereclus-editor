/**
 * A quotation.
 * The slash menu inserts one where the block that holds the caret allows it.
 * The caret is placed in the quotation's paragraph.
 */

import type { Editor } from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { Fragment, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { inlineFieldAt } from "../inline/index.ts";
import { placeBlock } from "../shared/place.ts";

/**
 * Enter on the last empty paragraph leaves the quotation, one level.
 * The paragraph is removed unless it is the quotation's only block, and the
 * caret stands in the paragraph after the quotation. A quotation inside a
 * statement or an environment stays inside that block. These run before the
 * default split, and a non-empty paragraph still splits where it stands.
 */
function leaveBlockquote(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return false;
  const quote = at.node(-1);
  if (quote.type.name !== "blockquote") return false;
  if (at.index(-1) !== quote.childCount - 1) return false;

  const onlyChild = quote.childCount === 1;
  const quotePos = at.before(-1);
  const afterQuote = quotePos + quote.nodeSize;
  let tr = editor.state.tr;
  if (!onlyChild) tr = tr.delete(at.before(), at.after());

  const mappedAfter = tr.mapping.map(afterQuote);
  const next = tr.doc.nodeAt(mappedAfter);
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  if (next?.type.name === "paragraph" && next.content.size === 0) {
    tr = tr.setSelection(TextSelection.create(tr.doc, mappedAfter + 1));
  } else {
    const slot = tr.doc.resolve(mappedAfter);
    if (!slot.parent.canReplaceWith(slot.index(), slot.index(), paragraph)) return false;
    tr = tr.insert(mappedAfter, paragraph.create());
    tr = tr.setSelection(TextSelection.create(tr.doc, mappedAfter + 1));
  }
  editor.view.dispatch(tr);
  return true;
}

/** An empty paragraph that is not the last block stays inside, so Enter does not split the quotation. */
function splitEmptyQuote(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return false;
  const quote = at.node(-1);
  if (quote.type.name !== "blockquote") return false;
  if (at.index(-1) === quote.childCount - 1) return false;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const after = at.after();
  let tr = editor.state.tr.insert(after, paragraph.create());
  tr = tr.setSelection(TextSelection.create(tr.doc, after + 1));
  editor.view.dispatch(tr);
  return true;
}

/** The quotation, with Enter lifting its last empty paragraph one level. */
export const PageBlockquote = Blockquote.extend({
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Enter: () => leaveBlockquote(this.editor) || splitEmptyQuote(this.editor),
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
