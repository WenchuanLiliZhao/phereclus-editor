/**
 * Reads remark-directive containers and leaves, plus block anchors already
 * written at the end of a paragraph, heading, or list-item line.
 * Serialization copies each block's `source` and does not rebuild markup.
 */

export interface Attrs {
  [key: string]: string;
}

export type Block =
  | { type: "raw"; source: string }
  | { type: "leaf"; name: string; label?: string; attrs: Attrs; source: string }
  | { type: "container"; name: string; attrs: Attrs; body: string; source: string }
  | { type: "anchor"; id: string; text: string; source: string };

const KNOWN_NAMES = new Set<string>(["callout", "toggle", "issue", "issue-query", "figure"]);

interface LineSpan {
  start: number;
  end: number;
  content: string;
}

interface FenceMark {
  marker: "`" | "~";
  count: number;
}

interface OpenMatch {
  colons: number;
  name: string;
  attrsInner: string | null;
}

interface LeafMatch {
  name: string;
  label: string | undefined;
  attrsInner: string | null;
}

interface Taken {
  block: Block;
  end: number;
}

export function parseDocument(markdown: string): Block[] {
  const blocks: Block[] = [];
  let cursor = 0;
  let rawStart = 0;

  const flush = (end: number): void => {
    if (end <= rawStart) return;
    blocks.push({ type: "raw", source: markdown.slice(rawStart, end) });
    rawStart = end;
  };

  while (cursor < markdown.length) {
    const line = lineAt(markdown, cursor);
    if (!isBlank(line.content)) {
      const container = tryContainer(markdown, line);
      if (container && container.end > cursor) {
        flush(cursor);
        blocks.push(container.block);
        cursor = container.end;
        rawStart = cursor;
        continue;
      }

      const leaf = tryLeaf(markdown, line);
      if (leaf && leaf.end > cursor) {
        flush(cursor);
        blocks.push(leaf.block);
        cursor = leaf.end;
        rawStart = cursor;
        continue;
      }

      if (matchCodeFence(line.content)) {
        const next = consumeCodeFence(markdown, line);
        cursor = next > cursor ? next : line.end;
        continue;
      }

      const anchor = tryAnchor(markdown, cursor);
      if (anchor && anchor.end > cursor) {
        flush(cursor);
        blocks.push(anchor.block);
        cursor = anchor.end;
        rawStart = cursor;
        continue;
      }
    }

    cursor = line.end > cursor ? line.end : markdown.length;
  }

  flush(markdown.length);
  return blocks;
}

export function serializeDocument(blocks: Block[]): string {
  return blocks.map((block) => block.source).join("");
}

function tryContainer(markdown: string, line: LineSpan): Taken | null {
  const open = matchContainerOpen(line.content);
  if (!open) return null;
  const close = findContainerClose(markdown, line.end, open.colons);
  if (!close) return null;
  const source = markdown.slice(line.start, close.end);
  const attrs = classifyAttrs(open.attrsInner);
  if (attrs === null || !KNOWN_NAMES.has(open.name)) {
    return { block: { type: "raw", source }, end: close.end };
  }
  return {
    block: {
      type: "container",
      name: open.name,
      attrs,
      body: markdown.slice(line.end, close.start),
      source,
    },
    end: close.end,
  };
}

function tryLeaf(markdown: string, line: LineSpan): Taken | null {
  const open = matchLeaf(line.content);
  if (!open) return null;
  const source = markdown.slice(line.start, line.end);
  const attrs = classifyAttrs(open.attrsInner);
  if (attrs === null || !KNOWN_NAMES.has(open.name)) {
    return { block: { type: "raw", source }, end: line.end };
  }
  return {
    block: leafBlock(open.name, open.label, attrs, source),
    end: line.end,
  };
}

function leafBlock(name: string, label: string | undefined, attrs: Attrs, source: string): Block {
  if (label === undefined) return { type: "leaf", name, attrs, source };
  return { type: "leaf", name, label, attrs, source };
}

function classifyAttrs(inner: string | null): Attrs | null {
  if (inner === null) return {};
  return parseAttrs(inner);
}

/**
 * A nested container uses a longer colon run than its parent.
 * Colon runs inside a fenced code block are not fences of this container.
 * An unclosed nested opener does not consume the parent's closing line.
 */
function findContainerClose(markdown: string, from: number, colons: number): LineSpan | null {
  let cursor = from;
  while (cursor < markdown.length) {
    const line = lineAt(markdown, cursor);
    const fence = matchCodeFence(line.content);
    if (fence) {
      const fenceEnd = skipCodeFence(markdown, line.end, fence);
      if (fenceEnd === null) return null;
      cursor = fenceEnd;
      continue;
    }
    const nested = matchContainerOpen(line.content);
    if (nested && nested.colons > colons) {
      const nestedClose = findContainerClose(markdown, line.end, nested.colons);
      if (nestedClose) {
        cursor = nestedClose.end;
        continue;
      }
    }
    if (isContainerClose(line.content, colons)) return line;
    if (line.end <= cursor) return null;
    cursor = line.end;
  }
  return null;
}

function tryAnchor(markdown: string, start: number): Taken | null {
  const first = lineAt(markdown, start);
  if (isBlank(first.content) || isIndentedCode(first.content)) return null;
  if (isAtxHeading(first.content) || isListItem(first.content)) {
    return anchorFromLines(markdown, [first]);
  }
  if (isParagraphInterrupt(first.content)) return null;

  const lines: LineSpan[] = [first];
  let cursor = first.end;
  while (cursor < markdown.length) {
    const next = lineAt(markdown, cursor);
    if (isBlank(next.content)) break;
    if (isSetextUnderline(next.content)) {
      lines.push(next);
      break;
    }
    if (isParagraphInterrupt(next.content)) break;
    lines.push(next);
    if (next.end <= cursor) break;
    cursor = next.end;
  }
  return anchorFromLines(markdown, lines);
}

function anchorFromLines(markdown: string, lines: readonly LineSpan[]): Taken | null {
  const first = lines[0];
  const last = lines[lines.length - 1];
  if (!first || !last) return null;
  const setext = lines.length >= 2 && isSetextUnderline(last.content);
  const contentLines = setext ? lines.slice(0, -1) : lines;
  const anchorLine = contentLines[contentLines.length - 1];
  if (!anchorLine) return null;
  const split = splitAnchor(anchorLine.content);
  if (!split) return null;
  const text = contentLines
    .map((line) => (line === anchorLine ? split.text : line.content))
    .join("\n");
  return {
    block: {
      type: "anchor",
      id: split.id,
      text,
      source: markdown.slice(first.start, last.end),
    },
    end: last.end,
  };
}

/** The marker is a caret already written at the end of the line. */
function splitAnchor(content: string): { text: string; id: string } | null {
  const mark = content.lastIndexOf("^");
  if (mark < 1) return null;
  const prev = content[mark - 1];
  if (prev !== " " && prev !== "\t") return null;
  const id = content.slice(mark + 1);
  if (!/^[A-Za-z0-9-]{1,32}$/.test(id)) return null;
  return { text: content.slice(0, mark - 1), id };
}

function lineAt(markdown: string, start: number): LineSpan {
  let contentEnd = start;
  while (contentEnd < markdown.length) {
    const ch = markdown[contentEnd];
    if (ch === "\n" || ch === "\r") break;
    contentEnd += 1;
  }
  let end = contentEnd;
  if (markdown[end] === "\r") {
    end += 1;
    if (markdown[end] === "\n") end += 1;
  } else if (markdown[end] === "\n") {
    end += 1;
  }
  return { start, end, content: markdown.slice(start, contentEnd) };
}

function isBlank(content: string): boolean {
  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (ch !== " " && ch !== "\t") return false;
  }
  return true;
}

function isIndentedCode(content: string): boolean {
  return /^(?: {4,}|\t)/.test(content);
}

function indentWidth(content: string): number | null {
  let i = 0;
  while (i < content.length && content[i] === " ") i += 1;
  if (i > 3) return null;
  return i;
}

function readColonRun(content: string, start: number): { count: number; end: number } {
  let i = start;
  while (i < content.length && content[i] === ":") i += 1;
  return { count: i - start, end: i };
}

function isAsciiLetter(ch: string | undefined): boolean {
  return ch !== undefined && ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z"));
}

function isNameChar(ch: string | undefined): boolean {
  return isAsciiLetter(ch) || (ch !== undefined && ch >= "0" && ch <= "9") || ch === "-";
}

function isKeyChar(ch: string | undefined): boolean {
  return isNameChar(ch) || ch === "_";
}

function readName(content: string, start: number): { name: string; end: number } | null {
  if (!isAsciiLetter(content[start])) return null;
  let i = start + 1;
  while (isNameChar(content[i])) i += 1;
  return { name: content.slice(start, i), end: i };
}

function hasOnlyTrailingWhitespace(content: string, start: number): boolean {
  for (let i = start; i < content.length; i += 1) {
    const ch = content[i];
    if (ch !== " " && ch !== "\t") return false;
  }
  return true;
}

function readLabel(content: string, start: number): { label: string; end: number } | null {
  if (content[start] !== "[") return null;
  const close = content.indexOf("]", start + 1);
  if (close === -1) return null;
  return { label: content.slice(start + 1, close), end: close + 1 };
}

function readBraceGroup(content: string, start: number): { inner: string; end: number } | null {
  if (content[start] !== "{") return null;
  let i = start + 1;
  const innerStart = i;
  while (i < content.length) {
    const ch = content[i];
    if (ch === '"') {
      i += 1;
      while (i < content.length && content[i] !== '"') i += 1;
      if (i >= content.length) return null;
      i += 1;
      continue;
    }
    if (ch === "}") return { inner: content.slice(innerStart, i), end: i + 1 };
    i += 1;
  }
  return null;
}

function matchContainerOpen(content: string): OpenMatch | null {
  const indent = indentWidth(content);
  if (indent === null) return null;
  const colons = readColonRun(content, indent);
  if (colons.count < 3) return null;
  const name = readName(content, colons.end);
  if (!name) return null;
  let i = name.end;
  let attrsInner: string | null = null;
  if (content[i] === "{") {
    const group = readBraceGroup(content, i);
    if (!group) return null;
    attrsInner = group.inner;
    i = group.end;
  }
  if (!hasOnlyTrailingWhitespace(content, i)) return null;
  return { colons: colons.count, name: name.name, attrsInner };
}

function matchLeaf(content: string): LeafMatch | null {
  const indent = indentWidth(content);
  if (indent === null) return null;
  const colons = readColonRun(content, indent);
  if (colons.count !== 2) return null;
  const name = readName(content, colons.end);
  if (!name) return null;
  let i = name.end;
  let label: string | undefined;
  if (content[i] === "[") {
    const group = readLabel(content, i);
    if (!group) return null;
    label = group.label;
    i = group.end;
  }
  let attrsInner: string | null = null;
  if (content[i] === "{") {
    const group = readBraceGroup(content, i);
    if (!group) return null;
    attrsInner = group.inner;
    i = group.end;
  }
  if (!hasOnlyTrailingWhitespace(content, i)) return null;
  return { name: name.name, label, attrsInner };
}

function isContainerClose(content: string, minColons: number): boolean {
  const indent = indentWidth(content);
  if (indent === null) return false;
  const colons = readColonRun(content, indent);
  if (colons.count < minColons) return false;
  return hasOnlyTrailingWhitespace(content, colons.end);
}

function parseAttrs(inner: string): Attrs | null {
  const attrs: Attrs = {};
  let i = 0;
  while (i < inner.length) {
    while (inner[i] === " " || inner[i] === "\t") i += 1;
    if (i >= inner.length) break;
    if (!isAsciiLetter(inner[i])) return null;
    const keyStart = i;
    i += 1;
    while (isKeyChar(inner[i])) i += 1;
    if (inner[i] !== "=") return null;
    const key = inner.slice(keyStart, i);
    i += 1;
    let value = "";
    if (inner[i] === '"') {
      i += 1;
      const valueStart = i;
      while (i < inner.length && inner[i] !== '"') i += 1;
      if (i >= inner.length) return null;
      value = inner.slice(valueStart, i);
      i += 1;
    } else {
      const valueStart = i;
      while (i < inner.length && inner[i] !== " " && inner[i] !== "\t") i += 1;
      value = inner.slice(valueStart, i);
    }
    if (i < inner.length && inner[i] !== " " && inner[i] !== "\t") return null;
    attrs[key] = value;
  }
  return attrs;
}

function matchCodeFence(content: string): FenceMark | null {
  const match = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(content);
  if (!match) return null;
  const fence = match[2] ?? "";
  const info = match[3] ?? "";
  const marker = fence[0];
  if ((marker !== "`" && marker !== "~") || (marker === "`" && info.includes("`"))) return null;
  return { marker, count: fence.length };
}

function isCodeFenceClose(content: string, fence: FenceMark): boolean {
  const match = /^( {0,3})(`+|~+)[ \t]*$/.exec(content);
  if (!match) return false;
  const run = match[2] ?? "";
  return run[0] === fence.marker && run.length >= fence.count;
}

function skipCodeFence(markdown: string, from: number, fence: FenceMark): number | null {
  let cursor = from;
  while (cursor < markdown.length) {
    const line = lineAt(markdown, cursor);
    if (isCodeFenceClose(line.content, fence)) return line.end;
    if (line.end <= cursor) return null;
    cursor = line.end;
  }
  return null;
}

function consumeCodeFence(markdown: string, line: LineSpan): number {
  const fence = matchCodeFence(line.content);
  if (!fence) return line.end;
  return skipCodeFence(markdown, line.end, fence) ?? markdown.length;
}

function isThematicBreak(content: string): boolean {
  return (
    /^ {0,3}(?:\*[ \t]*){3,}$/.test(content) ||
    /^ {0,3}(?:-[ \t]*){3,}$/.test(content) ||
    /^ {0,3}(?:_[ \t]*){3,}$/.test(content)
  );
}

function isSetextUnderline(content: string): boolean {
  return /^ {0,3}(?:=+|-+)[ \t]*$/.test(content);
}

function isAtxHeading(content: string): boolean {
  return /^ {0,3}#{1,6}(?:[ \t]|$)/.test(content);
}

function isListItem(content: string): boolean {
  if (isThematicBreak(content)) return false;
  return /^ {0,3}[-+*][ \t]+/.test(content) || /^ {0,3}\d{1,9}[.)][ \t]+/.test(content);
}

function isBlockQuote(content: string): boolean {
  return /^ {0,3}>/.test(content);
}

function isParagraphInterrupt(content: string): boolean {
  return (
    matchCodeFence(content) !== null ||
    matchContainerOpen(content) !== null ||
    matchLeaf(content) !== null ||
    isAtxHeading(content) ||
    isListItem(content) ||
    isBlockQuote(content) ||
    isThematicBreak(content)
  );
}
