/**
 * The two preset marks, qedstep and qed.
 * qedstep is a hollow square. qed is a filled square.
 * Each is an atom in the text. The sheet places it at the right of the line.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import "./qed.scss";

function qedKind(value: unknown): "step" | "end" {
  return value === "step" ? "step" : "end";
}

const Qed = Node.create({
  name: "qed",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,
  marks: "",

  addAttributes() {
    return {
      kind: {
        default: "end",
        parseHTML: (element) => qedKind(element.getAttribute("data-qed")),
        renderHTML: (attributes) => ({ "data-qed": qedKind(attributes.kind) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-qed]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, { contenteditable: "false" }),
      ["span", { "data-qed-mark": "" }],
    ];
  },
});

export const spec = {
  name: "qed",
  extension: Qed,
  editorExtension: Qed,
};
