import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { mathFromMarkdown } from "mdast-util-math";
import { gfm } from "micromark-extension-gfm";
import { math } from "micromark-extension-math";
import type { BlockRange } from "./types.ts";

/**
 * Judge used by every score. Independent of the editor under test.
 * GFM plus single-dollar math, matching the constructs the product already stores.
 */
export function parseMarkdown(markdown: string) {
  return fromMarkdown(markdown, {
    extensions: [gfm(), math()],
    mdastExtensions: [gfmFromMarkdown(), mathFromMarkdown()],
  });
}

/** Line and offset span of each top-level block. Blank lines between blocks are in neither span. */
export function topLevelRanges(markdown: string): BlockRange[] {
  const tree = parseMarkdown(markdown);
  const ranges: BlockRange[] = [];
  let index = 0;
  for (const child of tree.children) {
    const position = child.position;
    if (
      position == null ||
      position.start.offset == null ||
      position.end.offset == null
    ) {
      throw new Error(`top-level ${child.type} has no source offset`);
    }
    ranges.push({
      index,
      startLine: position.start.line,
      endLine: position.end.line,
      startOffset: position.start.offset,
      endOffset: position.end.offset,
    });
    index += 1;
  }
  return ranges;
}
