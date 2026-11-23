/**
 * The caption of a figure.
 * It is one text block, and it holds the inline content a paragraph holds.
 * Enter leaves it for the paragraph after the figure, since the figure holds one caption.
 */

import { Node, type Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";

function leaveCaption(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return false;
  const at = selection.$from;
  if (at.parent.type.name !== "figcaption" || at.depth < 1) return false;
  const figure = at.node(-1);
  if (figure.type.name !== "figure") return false;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const after = at.before(-1) + figure.nodeSize;
  let tr = editor.state.tr;
  const next = tr.doc.nodeAt(after);
  if (next?.type.name === "paragraph") {
    tr = tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
  } else {
    tr = tr.insert(after, paragraph.create({ opens: true }));
    tr = tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
  }
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

export const Figcaption = Node.create({
  name: "figcaption",
  priority: 1000,
  content: "inline*",
  isolating: true,
  selectable: false,

  parseHTML() {
    return [{ tag: "figcaption[data-figure-caption]" }];
  },

  renderHTML() {
    return ["figcaption", { "data-figure-caption": "" }, 0];
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => leaveCaption(this.editor),
    };
  },
});
