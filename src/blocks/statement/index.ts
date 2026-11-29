/**
 * The statement block.
 * The stored node is the kind, the id, and the aliases. The name is the first
 * child, and the numeral is not stored. The editor extension draws the head
 * from the numerals the host publishes.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import { statementKeys } from "./keys.ts";
import { titleGuard } from "../title.ts";
import { statementGuard, statementNumbersPlugin } from "./guard.ts";
import { readingFacePlugin } from "../reading-face.ts";
import { StatementRef } from "./reference.ts";
import { aliasesOf, statementTargetsPlugin } from "./targets.ts";
import "../reference-ink.scss";
import "./statement.scss";

export { publishStatementNumbers } from "./numbers.ts";

/** The blocks a statement body may hold. A paragraph is one of them. The name is not. */
export const statementBody = [
  "paragraph",
  "blockMath",
  "figure",
  "bulletList",
  "orderedList",
  "taskList",
  "table",
  "codeBlock",
  "blockquote",
] as const;

const body = statementBody.join(" | ");

function aliasesFrom(raw: string | null): string[] {
  if (raw === null || raw === "") return [];
  try {
    return aliasesOf(JSON.parse(raw));
  } catch {
    return [];
  }
}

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
  // The name takes the caret, so the start of the statement is no gap.
  allowGapCursor: false,

  addExtensions() {
    return [StatementName, statementKeys, StatementRef];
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
      aliases: {
        default: [],
        parseHTML: (element) => aliasesFrom(element.getAttribute("data-statement-aliases")),
        renderHTML: (attributes) => {
          const aliases = aliasesOf(attributes.aliases);
          if (aliases.length === 0) return {};
          return { "data-statement-aliases": JSON.stringify(aliases) };
        },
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
    return [statementNumbersPlugin(), readingFacePlugin(), statementGuard(), statementTargetsPlugin(), titleGuard()];
  },
});

export const spec = {
  name: "statement",
  extension: Statement,
  editorExtension: Statement,
};
