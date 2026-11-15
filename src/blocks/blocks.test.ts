import { Editor } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "../engines/tiptap/extensions.ts";
import { blockSpecs } from "./registry.ts";

describe("blocks", () => {
  test("registers each block once", () => {
    const names = blockSpecs().map((spec) => spec.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(
      expect.arrayContaining(["callout", "toggle", "issue", "issueQuery", "figure", "mermaid", "plot"]),
    );
  });

  test("each block survives a JSON round trip", () => {
    const editor = new Editor({ extensions: tiptapExtensions() });
    const content = blockSpecs().map((spec) => {
      const type = editor.schema.nodes[spec.name];
      if (type === undefined) throw new Error(spec.name);
      if (type.isAtom) return type.create().toJSON();
      return type.create(null, editor.schema.nodes.paragraph!.create()).toJSON();
    });
    const doc = { type: "doc", content };
    expect(Node.fromJSON(editor.schema, doc).toJSON()).toEqual(doc);
    editor.destroy();
  });
});
