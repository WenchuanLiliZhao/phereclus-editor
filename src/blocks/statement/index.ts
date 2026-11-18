/**
 * The statement block.
 * The stored node is the kind and the id. The name is the first child, and the
 * numeral is not stored. The editor extension draws the head from the numerals
 * the host publishes.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import { statementKeys } from "./keys.ts";
import { statementGuard, statementNumbersPlugin } from "./guard.ts";
import "./statement.scss";

export { publishStatementNumbers } from "./numbers.ts";

/** The blocks a statement body may hold. A paragraph is one of them. The name is not. */
export const statementBody = [
  "paragraph",
  "blockMath",
  "bulletList",
  "orderedList",
  "taskList",
  "table",
  "codeBlock",
  "blockquote",
] as const;

const body = statementBody.join(" | ");

const StatementName = Node.create({
  name: "statementName",
  content: "(text | inlineMath)*",
  marks: "",
  isolating: true,
  selectable: false,
  draggable: false,

  parseHTML() {
    return [{ tag: "div[data-statement-name]" }];
  },

  renderHTML() {
    return ["div", { "data-statement-name": "" }, 0];
  },
});

const Statement = Node.create({
  name: "statement",
  priority: 1000,
  group: "block",
  content: `statementName (${body})+`,
  defining: true,
  isolating: true,

  addExtensions() {
    return [StatementName, statementKeys];
  },

  addAttributes() {
    return {
      kind: {
        default: "theorem",
        parseHTML: (element) => element.getAttribute("data-statement-kind"),
        renderHTML: (attributes) => ({ "data-statement-kind": attributes.kind }),
      },
      id: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-statement-id") ?? "",
        renderHTML: (attributes) => ({ "data-statement-id": attributes.id }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-statement]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-statement": "" }), 0];
  },

  addProseMirrorPlugins() {
    return [statementNumbersPlugin(), statementGuard()];
  },
});

export const spec = {
  name: "statement",
  extension: Statement,
  editorExtension: Statement,
};
