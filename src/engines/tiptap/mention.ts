import { Node, mergeAttributes } from "@tiptap/core";

/** A bare `@issue-` / `@wiki-` / `@member-` / `@handoff-` token. The id is the whole token. */
export const Mention = Node.create({
  name: "mention",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return {
      id: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-mention") ?? "",
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
    return ["span", mergeAttributes(HTMLAttributes, { "data-mention": id }), id];
  },
  parseHTML() {
    return [{ tag: "span[data-mention]" }];
  },
});
