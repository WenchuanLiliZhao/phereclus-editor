import { describe, expect, test } from "vitest";
import { commentTokens, parseComment, type CommentBlock, type CommentInline } from "./comment-source.ts";

const statement = "dxIbrVdSQrSLXqpl3vo-u";

function text(inline: CommentInline): string {
  if (inline.type === "text" || inline.type === "code" || inline.type === "link") return inline.text;
  if (inline.type === "math") return inline.latex;
  return inline.children.map(text).join("");
}

describe("comment blocks", () => {
  test("a field line stands alone and a blank line separates paragraphs", () => {
    const blocks = parseComment("mk-tex:link lean=a.lean\n\nOne\nline\n\nTwo");
    expect(blocks.map((block) => block.type)).toEqual(["field", "paragraph", "paragraph"]);
    expect(blocks[0]).toEqual({ type: "field", text: "mk-tex:link lean=a.lean" });
    expect(textOf(blocks[1])).toBe("One\nline");
    expect(textOf(blocks[2])).toBe("Two");
  });

  test("a hyphen and a number each open one list, and the list has no second level", () => {
    const blocks = parseComment("- first $x$\n- second\n\n1. one\n2. two");
    expect(blocks[0]).toMatchObject({ type: "bullet" });
    expect(blocks[1]).toMatchObject({ type: "ordered" });
    const bullet = blocks[0];
    if (bullet?.type !== "bullet") throw new Error("expected a bullet list");
    expect(bullet.items[0]?.[1]).toEqual({ type: "math", latex: "x" });
    const ordered = blocks[1];
    if (ordered?.type !== "ordered") throw new Error("expected an ordered list");
    expect(ordered.items.map((item) => text(item[0] ?? { type: "text", text: "" }))).toEqual(["one", "two"]);
  });

  test("a display formula may run over more than one line, and an unclosed one stays text", () => {
    const closed = parseComment("$$\nx\n+ y\n$$");
    expect(closed).toEqual([{ type: "display", latex: "x\n+ y" }]);
    const open = parseComment("$$ x\nmk-tex:link lean=a");
    expect(open).toEqual([{ type: "paragraph", children: [{ type: "text", text: "$$ x\nmk-tex:link lean=a" }] }]);
  });
});

describe("comment lines", () => {
  test("dollars, code, and stars are read, and an unclosed mark stays text", () => {
    const [block] = parseComment("use $\\emptyset$ and `id` and *em* and **strong** and \\$x and $open");
    if (block?.type !== "paragraph") throw new Error("expected a paragraph");
    expect(block.children.map((inline) => inline.type)).toEqual(["text", "math", "text", "code", "text", "em", "text", "strong", "text"]);
    expect(block.children[1]).toEqual({ type: "math", latex: "\\emptyset" });
    expect(block.children[8]).toEqual({ type: "text", text: " and \\$x and $open" });
  });

  test("a link is an address or a statement, and any other target stays text", () => {
    const source = [
      "[Kelley](https://example.org/a)",
      `[Overview](@statement-${statement})`,
      "[no](javascript:alert(1))",
      "[short](@statement-abc)",
      "[open](https://example.org",
    ].join(" ");
    const [block] = parseComment(source);
    if (block?.type !== "paragraph") throw new Error("expected a paragraph");
    expect(block.children[0]).toEqual({ type: "link", text: "Kelley", kind: "external", href: "https://example.org/a" });
    expect(block.children[2]).toEqual({ type: "link", text: "Overview", kind: "statement", id: statement });
    expect(block.children.filter((inline) => inline.type === "link")).toHaveLength(2);
    const rest = block.children.map(text).join("");
    expect(rest).toContain("[no](javascript:alert(1))");
    expect(rest).toContain("[short](@statement-abc)");
    expect(rest).toContain("[open](https://example.org");
  });

  test("the source colors a field prefix and a link target", () => {
    const tokens = commentTokens(`mk-tex:link lean=a\nsee [Kelley](https://example.org)`);
    expect(tokens[0]).toEqual({ kind: "field", text: "mk-tex:" });
    expect(tokens.some((token) => token.kind === "link" && token.text === "(https://example.org)")).toBe(true);
    expect(tokens.some((token) => token.kind === "link" && token.text.includes("javascript"))).toBe(false);
  });
});

function textOf(block: CommentBlock | undefined): string {
  if (!block || block.type !== "paragraph") return "";
  return block.children.map(text).join("");
}
