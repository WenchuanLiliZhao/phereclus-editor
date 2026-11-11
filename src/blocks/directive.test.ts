import { Editor } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { tiptapAdapter } from "../engines/tiptap/adapter.ts";
import { tiptapExtensions } from "../engines/tiptap/extensions.ts";
import { blockSpecs } from "./registry.ts";

function markdownOf(source: string): string {
  const editor = new Editor({
    extensions: tiptapExtensions(),
    content: source,
    contentType: "markdown",
  });
  const names = editor.state.doc.content.content.map((node) => node.type.name);
  const native = editor.storage.markdown.manager.serialize(editor.getJSON());
  editor.destroy();
  return `${names.join(",")}\n${native}`;
}

describe("directive blocks", () => {
  test("registers each block once", () => {
    const names = blockSpecs().map((spec) => spec.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(
      expect.arrayContaining(["callout", "toggle", "issue", "issue-query", "mermaid", "plot"]),
    );
  });

  test("a callout is one block and renders the directive", () => {
    const source = ":::callout{tone=note}\nThe drawer sticks.\n:::\n";
    const result = markdownOf(source);
    expect(result.startsWith("callout\n")).toBe(true);
    expect(result).toContain(":::callout{tone=note}");
    expect(result).toContain("The drawer sticks.");
  });

  test("an issue leaf keeps the bare mention", () => {
    const source = "::issue[@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a]{status=todo}\n";
    const result = markdownOf(source);
    expect(result.startsWith("issue\n")).toBe(true);
    expect(result).toContain("@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a");
  });

  test("moving a block keeps both blocks' text", async () => {
    const loaded = await tiptapAdapter.load("Alpha\n\nBeta\n");
    const first = loaded.editor.state.doc.child(0);
    const second = loaded.editor.state.doc.child(1);
    const from = first.nodeSize;
    const tr = loaded.editor.state.tr.delete(from, from + second.nodeSize);
    tr.insert(tr.mapping.map(0), second);
    loaded.editor.view.dispatch(tr);
    const out = tiptapAdapter.serialize(loaded);
    expect(out).toContain("Alpha");
    expect(out).toContain("Beta");
    tiptapAdapter.release?.(loaded);
  });

  test("mermaid and plot fences are their own blocks", () => {
    expect(markdownOf("```mermaid\nflowchart LR\n  A-->B\n```\n")).toContain("mermaid");
    expect(markdownOf("```plot\nx = 1\n```\n")).toContain("plot");
  });
});
