/**
 * A reading of a comment, and the tokens of its source.
 * The comment is a small part of Markdown together with the dollars of TeX.
 * A line that begins with `mk-tex:` is a field and is not read as Markdown.
 * A structure that is not closed is text, and so is a link whose target is
 * neither an address nor a statement.
 */

import { ENTITY_ID_SRC } from "../../grammar/mentions.ts";
import { texTokens, type TexKind } from "./tex-source.ts";

export type CommentInline =
  | { type: "text"; text: string }
  | { type: "math"; latex: string }
  | { type: "code"; text: string }
  | { type: "em"; children: CommentInline[] }
  | { type: "strong"; children: CommentInline[] }
  | { type: "link"; text: string; kind: "external"; href: string }
  | { type: "link"; text: string; kind: "statement"; id: string };

export type CommentBlock =
  | { type: "field"; text: string }
  | { type: "paragraph"; children: CommentInline[] }
  | { type: "bullet"; items: CommentInline[][] }
  | { type: "ordered"; items: CommentInline[][] }
  | { type: "display"; latex: string };

const statementLink = new RegExp(`^@statement-${ENTITY_ID_SRC}$`);

/** The id of a statement link, or null when the target is not one. */
export function statementLinkId(target: string): string | null {
  const match = statementLink.exec(target.trim());
  return match?.[1] ?? null;
}

/** An address the shell may open, or null. The value is the trimmed target. */
export function externalLink(target: string): string | null {
  const trimmed = target.trim();
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") return trimmed;
  } catch {
    return null;
  }
  return null;
}

function isBlockStart(line: string): boolean {
  return line.startsWith("mk-tex:") || line.startsWith("$$") || line.startsWith("- ") || /^\d+\. /.test(line);
}

function closingDollar(source: string, from: number): number {
  for (let index = from; index < source.length; index += 1) {
    if (source[index] === "\\" && source[index + 1] === "$") {
      index += 1;
      continue;
    }
    if (source[index] === "$") return index;
  }
  return -1;
}

type LinkRange = { end: number; targetStart: number; valid: boolean };

/** A closed link that begins at `start`, which points at `[`. Invalid targets are reported and not read. */
export function linkRange(source: string, start: number): LinkRange | null {
  const marker = source.indexOf("](", start + 1);
  if (marker < 0) return null;
  const close = source.indexOf(")", marker + 2);
  if (close < 0) return null;
  const target = source.slice(marker + 2, close);
  const valid = statementLinkId(target) !== null || externalLink(target) !== null;
  return { end: close + 1, targetStart: marker + 1, valid };
}

function parseInline(source: string): CommentInline[] {
  const out: CommentInline[] = [];
  let text = "";
  let index = 0;
  const flush = () => {
    if (text === "") return;
    out.push({ type: "text", text });
    text = "";
  };
  while (index < source.length) {
    const mark = source[index];
    if (mark === "\\" && source[index + 1] === "$") {
      text += "\\$";
      index += 2;
      continue;
    }
    if (mark === "$") {
      const end = closingDollar(source, index + 1);
      if (end < 0) {
        text += source.slice(index);
        break;
      }
      flush();
      out.push({ type: "math", latex: source.slice(index + 1, end) });
      index = end + 1;
      continue;
    }
    if (mark === "`") {
      const end = source.indexOf("`", index + 1);
      if (end < 0) {
        text += source.slice(index);
        break;
      }
      flush();
      out.push({ type: "code", text: source.slice(index + 1, end) });
      index = end + 1;
      continue;
    }
    if (source.startsWith("**", index)) {
      const end = source.indexOf("**", index + 2);
      if (end < 0) {
        text += source.slice(index);
        break;
      }
      flush();
      out.push({ type: "strong", children: parseInline(source.slice(index + 2, end)) });
      index = end + 2;
      continue;
    }
    if (mark === "*") {
      const end = source.indexOf("*", index + 1);
      if (end < 0) {
        text += source.slice(index);
        break;
      }
      flush();
      out.push({ type: "em", children: parseInline(source.slice(index + 1, end)) });
      index = end + 1;
      continue;
    }
    if (mark === "[") {
      const found = linkRange(source, index);
      if (found?.valid) {
        const target = source.slice(found.targetStart + 1, found.end - 1);
        const label = source.slice(index + 1, found.targetStart - 1);
        const id = statementLinkId(target);
        flush();
        if (id !== null) out.push({ type: "link", text: label, kind: "statement", id });
        else out.push({ type: "link", text: label, kind: "external", href: externalLink(target) ?? target.trim() });
        index = found.end;
        continue;
      }
      if (found && !found.valid) {
        text += source.slice(index, found.end);
        index = found.end;
        continue;
      }
    }
    text += mark ?? "";
    index += 1;
  }
  flush();
  return out;
}

function takeDisplay(lines: readonly string[], index: number): { closed: boolean; latex: string; next: number; rest: string } {
  const first = (lines[index] ?? "").slice(2);
  const same = first.indexOf("$$");
  if (same >= 0) {
    return { closed: true, latex: first.slice(0, same), next: index + 1, rest: first.slice(same + 2) };
  }
  const collected = [first];
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    const line = lines[cursor] ?? "";
    const at = line.indexOf("$$");
    if (at >= 0) {
      collected.push(line.slice(0, at));
      return { closed: true, latex: collected.join("\n"), next: cursor + 1, rest: line.slice(at + 2) };
    }
    collected.push(line);
  }
  return { closed: false, latex: "", next: lines.length, rest: "" };
}

/** The blocks of a comment, in order. Blank lines separate them and are not kept. */
export function parseComment(source: string): CommentBlock[] {
  const lines = source.split("\n");
  const blocks: CommentBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      index += 1;
      continue;
    }
    if (line.startsWith("$$")) {
      const taken = takeDisplay(lines, index);
      if (!taken.closed) {
        blocks.push({ type: "paragraph", children: [{ type: "text", text: lines.slice(index).join("\n") }] });
        break;
      }
      blocks.push({ type: "display", latex: taken.latex.trim() });
      index = taken.next;
      if (taken.rest.trim() !== "") blocks.push({ type: "paragraph", children: parseInline(taken.rest) });
      continue;
    }
    if (line.startsWith("mk-tex:")) {
      blocks.push({ type: "field", text: line });
      index += 1;
      continue;
    }
    if (line.startsWith("- ")) {
      const items: CommentInline[][] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith("- ")) {
        items.push(parseInline((lines[index] ?? "").slice(2)));
        index += 1;
      }
      blocks.push({ type: "bullet", items });
      continue;
    }
    if (/^\d+\. /.test(line)) {
      const items: CommentInline[][] = [];
      while (index < lines.length && /^\d+\. /.test(lines[index] ?? "")) {
        items.push(parseInline((lines[index] ?? "").replace(/^\d+\. /, "")));
        index += 1;
      }
      blocks.push({ type: "ordered", items });
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length) {
      const next = lines[index] ?? "";
      if (next.trim() === "" || isBlockStart(next)) break;
      paragraph.push(next);
      index += 1;
    }
    blocks.push({ type: "paragraph", children: parseInline(paragraph.join("\n")) });
  }
  return blocks;
}

export type CommentTokenKind = TexKind | "field" | "link";

export type CommentToken = { kind: CommentTokenKind; text: string };

/** The source, split for color. A field prefix and a link target stand apart from the TeX tokens. */
export function commentTokens(source: string): CommentToken[] {
  const out: CommentToken[] = [];
  let plain = "";
  let index = 0;
  const flush = () => {
    if (plain === "") return;
    out.push(...texTokens(plain));
    plain = "";
  };
  while (index < source.length) {
    const lineStart = index === 0 || source[index - 1] === "\n";
    if (lineStart && source.startsWith("mk-tex:", index)) {
      flush();
      out.push({ kind: "field", text: "mk-tex:" });
      index += "mk-tex:".length;
      continue;
    }
    if (source[index] === "[") {
      const found = linkRange(source, index);
      if (found?.valid) {
        flush();
        out.push({ kind: "text", text: source.slice(index, found.targetStart) });
        out.push({ kind: "link", text: source.slice(found.targetStart, found.end) });
        index = found.end;
        continue;
      }
    }
    plain += source[index] ?? "";
    index += 1;
  }
  flush();
  return out;
}
