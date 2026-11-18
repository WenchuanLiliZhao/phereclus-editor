import { Editor, type JSONContent } from "@tiptap/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import type { DocNode } from "./node.ts";
import { tiptapExtensions } from "../engines/tiptap/extensions.ts";
import { storedJSON } from "../engines/tiptap/stored.ts";
import { checkDoc } from "./check.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/docs");

function load(name: string): DocNode {
  return JSON.parse(readFileSync(join(root, name), "utf8")) as DocNode;
}

describe("stored documents", () => {
  test.each(["basic.json"])("%s matches the editor schema", (name) => {
    const doc = load(name);
    expect(checkDoc(doc)).toBeNull();
    const editor = new Editor({ extensions: tiptapExtensions(), content: doc as JSONContent });
    expect(storedJSON(editor)).toEqual(doc);
    editor.destroy();
  });
});
