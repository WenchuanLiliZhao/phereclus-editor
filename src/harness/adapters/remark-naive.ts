import type { Root } from "mdast";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { EngineAdapter } from "../types.ts";

const processor = remark().use(remarkGfm).use(remarkMath);

/**
 * Parse then stringify with remark's defaults.
 * This is the normalization baseline: `_em_` becomes `*em*`, setext headings
 * become ATX, `+` lists become `*` lists. A star list is unchanged, because
 * remark's default bullet is `*`.
 */
export const remarkNaiveAdapter: EngineAdapter<Root> = {
  name: "remark-naive",
  load(markdown) {
    return processor.parse(markdown);
  },
  serialize(doc) {
    return processor.stringify(doc);
  },
  topLevelCount(doc) {
    return doc.children.length;
  },
  insertAtBlock(doc, index, text) {
    if (text.includes("\n")) {
      throw new Error("insert text must not contain a newline");
    }
    const clone = structuredClone(doc);
    const block = clone.children[index];
    if (!block) throw new Error(`no block ${index}`);
    if (!insertInto(block, text)) {
      throw new Error(`block ${index} has nowhere to insert text`);
    }
    return clone;
  },
};

function insertInto(node: unknown, text: string): boolean {
  if (node == null || typeof node !== "object") return false;
  const record = node as { type?: string; value?: unknown; children?: unknown[] };
  if (record.type === "text" && typeof record.value === "string") {
    record.value = text + record.value;
    return true;
  }
  if (
    (record.type === "code" ||
      record.type === "math" ||
      record.type === "html" ||
      record.type === "inlineMath") &&
    typeof record.value === "string"
  ) {
    record.value = text + record.value;
    return true;
  }
  if (Array.isArray(record.children)) {
    for (const child of record.children) {
      if (insertInto(child, text)) return true;
    }
  }
  return false;
}
