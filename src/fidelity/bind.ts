import { topLevelRanges } from "../harness/judge.ts";

/** Anything ProseMirror-shaped enough to compare by identity and by `eq`. */
export interface EqNode {
  eq(other: this): boolean;
}

export interface BoundBlock<N extends EqNode> {
  index: number;
  node: N;
  gapBefore: string;
  source: string;
}

export interface SourceBinding<N extends EqNode> {
  /** False when the editor's blocks cannot be aligned with the source blocks. */
  aligned: boolean;
  originals: BoundBlock<N>[];
  trailing: string;
  byIdentity: WeakMap<N, BoundBlock<N>>;
}

/**
 * Pair top-level editor nodes with the source spans of the markdown they were
 * loaded from. Call this only after the editor has finished schema fixup.
 * A run of empty padding nodes past the end of the source is ignored, so an
 * editor that always keeps a trailing empty paragraph can still align.
 */
export function bindSource<N extends EqNode>(
  markdown: string,
  nodes: readonly N[],
  isPadding: (node: N) => boolean,
): SourceBinding<N> {
  const ranges = topLevelRanges(markdown);
  let content = nodes;
  while (content.length > ranges.length && content.length > 0) {
    const last = content[content.length - 1];
    if (!last || !isPadding(last)) break;
    content = content.slice(0, -1);
  }

  const byIdentity = new WeakMap<N, BoundBlock<N>>();
  if (content.length !== ranges.length) {
    return { aligned: false, originals: [], trailing: "", byIdentity };
  }

  let cursor = 0;
  const originals: BoundBlock<N>[] = [];
  for (let index = 0; index < ranges.length; index += 1) {
    const range = ranges[index];
    const node = content[index];
    if (!range || !node) {
      return { aligned: false, originals: [], trailing: "", byIdentity: new WeakMap() };
    }
    if (range.startOffset < cursor || range.endOffset < range.startOffset) {
      throw new Error(`block ${index} overlaps an earlier block`);
    }
    const bound: BoundBlock<N> = {
      index,
      node,
      gapBefore: markdown.slice(cursor, range.startOffset),
      source: markdown.slice(range.startOffset, range.endOffset),
    };
    cursor = range.endOffset;
    originals.push(bound);
    byIdentity.set(node, bound);
  }

  return {
    aligned: true,
    originals,
    trailing: markdown.slice(cursor),
    byIdentity,
  };
}

export interface SerializeOptions<N extends EqNode> {
  isPadding: (node: N) => boolean;
  /** Markdown for one block, without surrounding blank lines. */
  serializeFresh: (node: N) => string;
}

/**
 * Emit original bytes for blocks that are still the same node, or `eq` to an
 * unused original, when they still follow their original predecessor.
 * A block the editor rewrote is serialized with `serializeFresh`.
 * Unchanged order reconstructs the file exactly, including the trailing bytes.
 */
export function serializeBound<N extends EqNode>(
  binding: SourceBinding<N>,
  nodes: readonly N[],
  options: SerializeOptions<N>,
): string {
  if (!binding.aligned) {
    const fresh = nodes.filter((node) => !options.isPadding(node));
    const body = fresh
      .map((node) => options.serializeFresh(node).replace(/^\n+|\n+$/g, ""))
      .join("\n\n");
    return body.length === 0 ? "" : `${body}\n`;
  }

  const used = new Set<number>();
  let out = "";
  let expected = 0;
  let orderly = true;
  const contentCount = nodes.filter((node) => !options.isPadding(node)).length;
  const sameShape = contentCount === binding.originals.length;

  for (const node of nodes) {
    const match = takeMatch(binding, node, used);
    if (match && match.index === expected && orderly) {
      out += match.gapBefore + match.source;
      expected = match.index + 1;
      continue;
    }
    if (!match && options.isPadding(node)) continue;
    const slot = binding.originals[expected];
    if (!match && sameShape && orderly && slot) {
      const body = options.serializeFresh(node).replace(/^\n+|\n+$/g, "");
      out += slot.gapBefore + body;
      expected += 1;
      continue;
    }
    orderly = false;
    out = appendFresh(out, match ? match.source : options.serializeFresh(node));
  }

  if (orderly && expected === binding.originals.length) {
    return out + binding.trailing;
  }
  if (binding.trailing.endsWith("\n") && out.length > 0 && !out.endsWith("\n")) {
    return `${out}\n`;
  }
  return out;
}

function takeMatch<N extends EqNode>(
  binding: SourceBinding<N>,
  node: N,
  used: Set<number>,
): BoundBlock<N> | undefined {
  const direct = binding.byIdentity.get(node);
  if (direct && !used.has(direct.index)) {
    used.add(direct.index);
    return direct;
  }
  const byValue = binding.originals.find(
    (candidate) => !used.has(candidate.index) && candidate.node.eq(node),
  );
  if (!byValue) return undefined;
  used.add(byValue.index);
  return byValue;
}

function appendFresh(out: string, block: string): string {
  const body = block.replace(/^\n+|\n+$/g, "");
  if (body.length === 0) return out;
  if (out.length === 0) return body;
  const base = out.replace(/\n*$/, "");
  return `${base}\n\n${body}`;
}
