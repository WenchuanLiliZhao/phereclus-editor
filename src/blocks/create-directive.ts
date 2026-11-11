import { Node, mergeAttributes } from "@tiptap/core";
import type { MarkdownToken } from "@tiptap/core";
import { parseAttrs, serializeAttrs } from "./attrs.ts";

function tokenAttrs(token: MarkdownToken): Record<string, string> {
  const raw = token.attrText;
  return raw && typeof raw === "string" ? parseAttrs(raw) : {};
}

/** A `::name[label]{attrs}` line. One top-level markdown block, so fidelity can keep its bytes. */
export function leafDirective(name: string) {
  const pattern = new RegExp(
    `^::${name}(?![A-Za-z0-9-])(?:\\[([^\\]]*)\\])?(\\{[^}\\n]*\\})?(?=\\n|$)`,
  );
  return Node.create({
    name,
    group: "block",
    atom: true,
    draggable: true,
    addAttributes() {
      return {
        label: { default: "" },
        attrs: { default: {} },
      };
    },
    markdownTokenizer: {
      name,
      level: "block",
      start: (src) => src.indexOf(`::${name}`),
      tokenize: (src) => {
        const match = pattern.exec(src);
        if (!match) return undefined;
        return {
          type: name,
          raw: match[0],
          label: match[1] ?? "",
          attrText: match[2] ?? "",
        };
      },
    },
    parseMarkdown(token) {
      return {
        type: name,
        attrs: { label: typeof token.label === "string" ? token.label : "", attrs: tokenAttrs(token) },
      };
    },
    renderMarkdown(node) {
      const label = typeof node.attrs?.label === "string" ? node.attrs.label : "";
      const attrs = serializeAttrs(node.attrs?.attrs as Record<string, string> | undefined);
      const bracket = label ? `[${label}]` : "";
      return `::${name}${bracket}${attrs}`;
    },
    renderHTML({ HTMLAttributes }) {
      return ["div", mergeAttributes(HTMLAttributes, { "data-block": name })];
    },
    parseHTML() {
      return [{ tag: `div[data-block="${name}"]` }];
    },
  });
}

/** A `:::name{attrs}` container. The body is parsed as markdown blocks. */
export function containerDirective(name: string) {
  const pattern = new RegExp(
    `^:::${name}(?![A-Za-z0-9-])(\\{[^}\\n]*\\})?\\n([\\s\\S]*?)\\n::: *(?=\\n|$)`,
  );
  return Node.create({
    name,
    group: "block",
    content: "block+",
    defining: true,
    draggable: true,
    addAttributes() {
      return { attrs: { default: {} } };
    },
    markdownTokenizer: {
      name,
      level: "block",
      start: (src) => src.indexOf(`:::${name}`),
      tokenize: (src, _tokens, lexer) => {
        const match = pattern.exec(src);
        if (!match) return undefined;
        return {
          type: name,
          raw: match[0],
          attrText: match[1] ?? "",
          tokens: lexer.blockTokens(match[2] ?? ""),
        };
      },
    },
    parseMarkdown(token, helpers) {
      return {
        type: name,
        attrs: { attrs: tokenAttrs(token) },
        content: helpers.parseChildren(token.tokens ?? []),
      };
    },
    renderMarkdown(node, helpers) {
      const attrs = serializeAttrs(node.attrs?.attrs as Record<string, string> | undefined);
      const body = helpers.renderChildren(node.content ?? []).replace(/\n+$/, "");
      return `:::${name}${attrs}\n${body}\n:::`;
    },
    renderHTML({ HTMLAttributes }) {
      return ["div", mergeAttributes(HTMLAttributes, { "data-block": name }), 0];
    },
    parseHTML() {
      return [{ tag: `div[data-block="${name}"]` }];
    },
  });
}

/** A fenced block whose info string is exactly `name`, rendered apart from ordinary code. */
export function fenceDirective(name: string) {
  const pattern = new RegExp(`^\`\`\`${name}[^\\n]*\\n([\\s\\S]*?)\\n\`\`\`(?=\\n|$)`);
  return Node.create({
    name,
    group: "block",
    atom: true,
    draggable: true,
    addAttributes() {
      return { code: { default: "" } };
    },
    markdownTokenizer: {
      name,
      level: "block",
      start: (src) => src.indexOf(`\`\`\`${name}`),
      tokenize: (src) => {
        const match = pattern.exec(src);
        if (!match) return undefined;
        return { type: name, raw: match[0], code: match[1] ?? "" };
      },
    },
    parseMarkdown(token) {
      return { type: name, attrs: { code: typeof token.code === "string" ? token.code : "" } };
    },
    renderMarkdown(node) {
      const code = typeof node.attrs?.code === "string" ? node.attrs.code : "";
      return `\`\`\`${name}\n${code}\n\`\`\``;
    },
    renderHTML({ HTMLAttributes }) {
      return ["pre", mergeAttributes(HTMLAttributes, { "data-block": name })];
    },
    parseHTML() {
      return [{ tag: `pre[data-block="${name}"]` }];
    },
  });
}
