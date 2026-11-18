/**
 * A reading of a TeX source, for the block formula's field.
 * A command, a comment, a brace, and a number are marked. The rest is text.
 */

export type TexKind = "text" | "command" | "comment" | "brace" | "number";

export type TexToken = { kind: TexKind; text: string };

export function texTokens(source: string): TexToken[] {
  const out: TexToken[] = [];
  let index = 0;
  while (index < source.length) {
    const mark = source[index];
    if (mark === "%") {
      let end = index + 1;
      while (end < source.length && source[end] !== "\n") end += 1;
      out.push({ kind: "comment", text: source.slice(index, end) });
      index = end;
      continue;
    }
    if (mark === "\\") {
      let end = index + 1;
      if (end < source.length && /[A-Za-z]/.test(source[end] ?? "")) {
        while (end < source.length && /[A-Za-z]/.test(source[end] ?? "")) end += 1;
      } else if (end < source.length) {
        end += 1;
      }
      out.push({ kind: "command", text: source.slice(index, end) });
      index = end;
      continue;
    }
    if (mark === "{" || mark === "}") {
      out.push({ kind: "brace", text: mark });
      index += 1;
      continue;
    }
    if (mark !== undefined && /[0-9]/.test(mark)) {
      let end = index + 1;
      while (end < source.length && /[0-9.]/.test(source[end] ?? "")) end += 1;
      out.push({ kind: "number", text: source.slice(index, end) });
      index = end;
      continue;
    }
    let end = index + 1;
    while (end < source.length) {
      const next = source[end];
      if (next === undefined || next === "\\" || next === "%" || next === "{" || next === "}" || /[0-9]/.test(next)) break;
      end += 1;
    }
    out.push({ kind: "text", text: source.slice(index, end) });
    index = end;
  }
  return out;
}
