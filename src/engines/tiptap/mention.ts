import { Node, mergeAttributes } from "@tiptap/core";

const MENTION = /^@(?:issue-[A-Za-z0-9_-]{21}(?:::[A-Za-z0-9_-]{21})?|wiki-[A-Za-z0-9_-]{21}|member-[A-Za-z0-9_-]{21}|handoff-[A-Za-z0-9_-]{21})/;

/** Bare `@issue-` / `@wiki-` / `@member-` / `@handoff-` tokens, serialized without markdown escapes. */
export const Mention = Node.create({
  name: "mention",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { id: { default: "" } };
  },
  markdownTokenizer: {
    name: "mention",
    level: "inline",
    start: (src) => {
      const index = src.search(/@(?:issue|wiki|member|handoff)-/);
      return index;
    },
    tokenize: (src) => {
      const match = MENTION.exec(src);
      if (!match) return undefined;
      return { type: "mention", raw: match[0], id: match[0] };
    },
  },
  parseMarkdown(token) {
    return { type: "mention", attrs: { id: token.raw ?? "" } };
  },
  renderMarkdown(node) {
    return typeof node.attrs?.id === "string" ? node.attrs.id : "";
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-mention": node.attrs.id as string }), node.attrs.id as string];
  },
  parseHTML() {
    return [{ tag: "span[data-mention]" }];
  },
});
