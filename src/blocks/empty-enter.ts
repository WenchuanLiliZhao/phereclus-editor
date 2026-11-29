/**
 * Enter in an empty paragraph of a container.
 * The last empty paragraph leaves the container, as an empty list item leaves
 * its list. The paragraph is removed unless it is the container's only body
 * block, and the caret stands in the paragraph after the container. An empty
 * paragraph that is not last stays inside: Enter inserts another paragraph
 * there, so the container is not split. A list is not handled here. Its own
 * key already leaves an empty item.
 */

import type { Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

export type ContainerLeave = {
  /** The node whose body holds the paragraph. */
  name: string;
  /** Children that precede the body. A statement's name is one. A quotation has none. */
  bodyStart: number;
};

function holds(doc: ProseNode): boolean {
  try {
    doc.check();
    return true;
  } catch {
    return false;
  }
}

function emptyParagraph(editor: Editor, options: ContainerLeave): { index: number } | null {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parent.content.size !== 0 || at.depth < 2) return null;
  const container = at.node(-1);
  if (container.type.name !== options.name) return null;
  const index = at.index(-1);
  if (index < options.bodyStart) return null;
  return { index };
}

/** The last body block. The paragraph is removed unless it is the only one, and the caret stands after the container. */
function leaveAfter(editor: Editor, options: ContainerLeave): boolean {
  const at = editor.state.selection.$from;
  const container = at.node(-1);
  const onlyBody = container.childCount === options.bodyStart + 1;
  const afterContainer = at.before(-1) + container.nodeSize;
  let tr = editor.state.tr;
  if (!onlyBody) tr = tr.delete(at.before(), at.after());

  const mappedAfter = tr.mapping.map(afterContainer);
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
  if (!holds(tr.doc)) return false;
  editor.view.dispatch(tr);
  return true;
}

/** An empty paragraph that is not the last block stays inside, so Enter does not split the container. */
function stayInside(editor: Editor): boolean {
  const at = editor.state.selection.$from;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const after = at.after();
  let tr = editor.state.tr.insert(after, paragraph.create());
  tr = tr.setSelection(TextSelection.create(tr.doc, after + 1));
  if (!holds(tr.doc)) return false;
  editor.view.dispatch(tr);
  return true;
}

/** Enter on an empty paragraph of the container. A paragraph that is not empty is left to the default split. */
export function leaveContainer(editor: Editor, options: ContainerLeave): boolean {
  const found = emptyParagraph(editor, options);
  if (!found) return false;
  const container = editor.state.selection.$from.node(-1);
  if (found.index === container.childCount - 1) return leaveAfter(editor, options);
  return stayInside(editor);
}
