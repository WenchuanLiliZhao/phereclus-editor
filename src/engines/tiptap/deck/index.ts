/**
 * The deck of a page, as one paragraph.
 * Plain text is stored as a string. A mark or an inline node is stored as the paragraph.
 * Enter does not split the paragraph. The editor that mounts this schema leaves the deck instead.
 */

import { Extension, type JSONContent } from "@tiptap/core";
import { Node } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import { PageRef } from "../../../blocks/page-ref/index.ts";
import { StatementRef } from "../../../blocks/statement/reference.ts";
import { statementTargetsPlugin } from "../../../blocks/statement/targets.ts";
import type { DocNode } from "../../../document/node.ts";
import { InlineFocus } from "../schema/focus.ts";
import { InlineMathNode } from "../math/index.ts";
import { MathPreview } from "../math/preview.ts";
import { Mention } from "../schema/mention.ts";

const DeckDocument = Node.create({
  name: "doc",
  topNode: true,
  content: "paragraph",
});

const DeckTargets = Node.create({
  name: "deckTargets",
  addProseMirrorPlugins() {
    return [statementTargetsPlugin()];
  },
});

/** Enter stays in this paragraph. The mounted editor leaves the deck on that key. */
const DeckKeys = Extension.create({
  name: "deckKeys",
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Enter: () => true,
    };
  },
});

/** The word shown in an empty deck. Clicks pass through it to the line. */
export const DeckPlaceholder = Extension.create({
  name: "deckPlaceholder",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const paragraph = state.doc.firstChild;
            if (paragraph === null || paragraph.content.size > 0) return null;
            return DecorationSet.create(state.doc, [
              Decoration.node(0, paragraph.nodeSize, { "data-deck-placeholder": "" }),
            ]);
          },
        },
      }),
    ];
  },
});

/** The schema of the deck. It holds one paragraph, and that paragraph holds inline content. */
export function deckExtensions() {
  return [
    DeckDocument,
    StarterKit.configure({
      document: false,
      heading: false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      codeBlock: false,
      horizontalRule: false,
      dropcursor: false,
      gapcursor: false,
    }),
    DeckKeys,
    DeckPlaceholder,
    DeckTargets,
    InlineFocus,
    MathPreview,
    InlineMathNode,
    Mention,
    StatementRef,
    PageRef,
  ];
}

/** Whether the deck has anything to show when the title is not being edited. */
export function deckHasText(value: string | DocNode): boolean {
  if (typeof value === "string") return value.trim() !== "";
  return (value.content ?? []).some(
    (child) => child.type !== "text" || (child.marks?.length ?? 0) > 0 || (child.text ?? "").trim() !== "",
  );
}

/** The editor document for a stored deck. */
export function deckDocument(value: string | DocNode): DocNode {
  if (typeof value === "string") {
    const paragraph: DocNode =
      value === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: value }] };
    return { type: "doc", content: [paragraph] };
  }
  return { type: "doc", content: [value] };
}

/** The value to store. An empty paragraph and a plain sentence are strings. */
export function storedDeck(doc: DocNode): string | DocNode {
  const paragraph = doc.content?.[0];
  if (paragraph === undefined || paragraph.type !== "paragraph") return "";
  const content = paragraph.content ?? [];
  if (content.length === 0) return "";
  const only = content.length === 1 ? content[0] : undefined;
  if (only?.type === "text" && (only.marks === undefined || only.marks.length === 0)) return only.text ?? "";
  return { type: "paragraph", content };
}

export function deckJson(value: string | DocNode): JSONContent {
  return deckDocument(value) as JSONContent;
}
