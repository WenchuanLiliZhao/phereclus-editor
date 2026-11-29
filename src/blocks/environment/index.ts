/**
 * An unnumbered environment, in the shape of a TeX environment such as proof.
 * The stored node is the kind. The head is the first child. An empty head
 * shows the kind's word. Text in the head replaces that word. A proof draws
 * an open square at its end. The square is not stored.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import { statementBody } from "../statement/index.ts";
import { environmentHeadPlugin } from "./head.ts";
import { environmentKeys } from "./keys.ts";
import { qedPlugin } from "./qed.ts";
import "./environment.scss";

const body = statementBody.join(" | ");

const EnvironmentHead = Node.create({
  name: "environmentHead",
  content: "(text | inlineMath)*",
  marks: "",
  isolating: true,
  selectable: false,
  draggable: false,

  parseHTML() {
    return [{ tag: "div[data-environment-head]" }];
  },

  renderHTML() {
    return ["div", { "data-environment-head": "" }, 0];
  },
});

const Environment = Node.create({
  name: "environment",
  priority: 1000,
  group: "block",
  content: `environmentHead (${body})+`,
  defining: true,
  isolating: true,
  // The head takes the caret, so the start of the environment is no gap.
  allowGapCursor: false,

  addExtensions() {
    return [EnvironmentHead, environmentKeys];
  },

  addAttributes() {
    return {
      kind: {
        default: "proof",
        parseHTML: (element) => element.getAttribute("data-environment-kind") ?? "proof",
        renderHTML: (attributes) => ({ "data-environment-kind": attributes.kind }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-environment]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-environment": "" }), 0];
  },

  addProseMirrorPlugins() {
    return [environmentHeadPlugin(), qedPlugin()];
  },
});

export const spec = {
  name: "environment",
  extension: Environment,
  editorExtension: Environment,
};
