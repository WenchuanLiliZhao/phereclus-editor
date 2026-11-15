/**
 * A block with named attributes. The document stores those names, and the
 * HTML form exists so a copied block can be pasted back.
 */

import { Node, mergeAttributes } from "@tiptap/core";

export function blockNode(options: {
  name: string;
  atom?: boolean;
  content?: string;
  attrs: Record<string, { default: string }>;
}) {
  const atom = options.atom ?? false;
  return Node.create({
    name: options.name,
    group: "block",
    atom,
    ...(atom ? {} : { content: options.content ?? "block+", defining: true }),
    draggable: true,
    addAttributes() {
      return Object.fromEntries(
        Object.entries(options.attrs).map(([key, spec]) => [
          key,
          {
            default: spec.default,
            parseHTML: (element: HTMLElement) => element.getAttribute(`data-${key}`) ?? spec.default,
            renderHTML: (attributes: Record<string, unknown>) => {
              const value = attributes[key];
              return typeof value === "string" ? { [`data-${key}`]: value } : {};
            },
          },
        ]),
      );
    },
    parseHTML() {
      return [{ tag: `div[data-block="${options.name}"]` }];
    },
    renderHTML({ HTMLAttributes }) {
      const attributes = mergeAttributes(HTMLAttributes, { "data-block": options.name });
      return atom ? ["div", attributes] : ["div", attributes, 0];
    },
  });
}
