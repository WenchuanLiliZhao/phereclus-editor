import type { EngineAdapter } from "../types.ts";
import { topLevelRanges } from "../judge.ts";

/** Pass-through adapter. A correct harness scores this as all-pass. */
export const identityAdapter: EngineAdapter<string> = {
  name: "identity",
  load(markdown) {
    return markdown;
  },
  serialize(doc) {
    return doc;
  },
  topLevelCount(doc) {
    return topLevelRanges(doc).length;
  },
  insertAtBlock(doc, index, text) {
    if (text.includes("\n")) {
      throw new Error("insert text must not contain a newline");
    }
    const range = topLevelRanges(doc)[index];
    if (!range) throw new Error(`no block ${index}`);
    return doc.slice(0, range.startOffset) + text + doc.slice(range.startOffset);
  },
};
